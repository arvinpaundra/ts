import type { Duplex } from "./pipe.ts"

export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E>(error: E): Result<never, E> => ({ ok: false, error })


export interface ContainerInfo {
  readonly id: string
  readonly status: "created" | "running" | "exited"
}

export interface Methods {
  readonly ps: { readonly params: { readonly all: boolean }; readonly result: readonly ContainerInfo[] }
  readonly logs: { readonly params: { readonly id: string; readonly tail: number }; readonly result: readonly string[] }
  readonly stop: { readonly params: { readonly id: string; readonly graceMs: number }; readonly result: { readonly stopped: boolean } }
}
export type MethodName = keyof Methods

export const ErrorCode = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603,
} as const

export class RpcFailure extends Error {
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}


type Decoder<T> = (input: unknown) => Result<T, string>
type Fields = Readonly<Record<string, unknown>>

const isRecord = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)
const isInt = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value)

function string(record: Fields, path: string, name: string): Result<string, string> {
  const value = record[name]
  return typeof value === "string" ? ok(value) : err(`${path}.${name}: expected string`)
}

function integer(record: Fields, path: string, name: string): Result<number, string> {
  const value = record[name]
  return isInt(value) ? ok(value) : err(`${path}.${name}: expected integer`)
}

function boolean(record: Fields, path: string, name: string): Result<boolean, string> {
  const value = record[name]
  return typeof value === "boolean" ? ok(value) : err(`${path}.${name}: expected boolean`)
}

const decodeContainerInfo = (input: unknown, path: string): Result<ContainerInfo, string> => {
  if (!isRecord(input)) return err(`${path}: expected object`)
  const id = string(input, path, "id")
  if (!id.ok) return id
  const status = input["status"]
  if (status !== "created" && status !== "running" && status !== "exited") {
    return err(`${path}.status: expected created, running or exited`)
  }
  return ok({ id: id.value, status })
}

export const paramDecoders: { readonly [M in MethodName]: Decoder<Methods[M]["params"]> } = {
  ps(input) {
    if (!isRecord(input)) return err("params: expected object")
    const all = boolean(input, "params", "all")
    return all.ok ? ok({ all: all.value }) : all
  },
  logs(input) {
    if (!isRecord(input)) return err("params: expected object")
    const id = string(input, "params", "id")
    if (!id.ok) return id
    const tail = integer(input, "params", "tail")
    return tail.ok ? ok({ id: id.value, tail: tail.value }) : tail
  },
  stop(input) {
    if (!isRecord(input)) return err("params: expected object")
    const id = string(input, "params", "id")
    if (!id.ok) return id
    const graceMs = integer(input, "params", "graceMs")
    return graceMs.ok ? ok({ id: id.value, graceMs: graceMs.value }) : graceMs
  },
}

export const resultDecoders: { readonly [M in MethodName]: Decoder<Methods[M]["result"]> } = {
  ps(input) {
    if (!Array.isArray(input)) return err("result: expected array")
    const items: ContainerInfo[] = []
    for (const [index, item] of input.entries()) {
      const info = decodeContainerInfo(item, `result[${index}]`)
      if (!info.ok) return info
      items.push(info.value)
    }
    return ok(items)
  },
  logs(input) {
    if (!Array.isArray(input)) return err("result: expected array")
    const lines: string[] = []
    for (const [index, item] of input.entries()) {
      if (typeof item !== "string") return err(`result[${index}]: expected string`)
      lines.push(item)
    }
    return ok(lines)
  },
  stop(input) {
    if (!isRecord(input)) return err("result: expected object")
    const stopped = boolean(input, "result", "stopped")
    return stopped.ok ? ok({ stopped: stopped.value }) : stopped
  },
}


export function encodeRequest<M extends MethodName>(id: number, method: M, params: Methods[M]["params"]): string {
  return `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`
}

export const encodeResult = (id: number, result: unknown): string => `${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`

export const encodeError = (id: number | null, code: number, message: string): string =>
  `${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`

export type RpcResponse =
  | { readonly _tag: "Ok"; readonly id: number; readonly result: unknown }
  | { readonly _tag: "Err"; readonly id: number | null; readonly error: { readonly code: number; readonly message: string } }

export function decodeResponse(line: string): Result<RpcResponse, string> {
  let json: unknown
  try {
    json = JSON.parse(line)
  } catch {
    return err("invalid json")
  }
  if (!isRecord(json)) return err("response: expected object")
  if (json["jsonrpc"] !== "2.0") return err('response.jsonrpc: expected "2.0"')
  const id = json["id"]
  if (id !== null && !isInt(id)) return err("response.id: expected integer or null")
  const hasResult = "result" in json
  const hasError = "error" in json
  if (hasResult === hasError) return err("response: expected exactly one of result and error")
  if (hasResult) {
    if (id === null) return err("response.id: expected integer")
    return ok({ _tag: "Ok", id, result: json["result"] })
  }
  const error = json["error"]
  if (!isRecord(error) || !isInt(error["code"]) || typeof error["message"] !== "string") {
    return err("response.error: expected { code: integer, message: string }")
  }
  return ok({ _tag: "Err", id, error: { code: error["code"], message: error["message"] } })
}

export async function* lines(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let carry = ""
  for await (const chunk of chunks) {
    const parts = (carry + chunk).split("\n")
    carry = parts.pop() ?? ""
    for (const part of parts) yield part.endsWith("\r") ? part.slice(0, -1) : part
  }
}


export type RpcError =
  | { readonly _tag: "Remote"; readonly code: number; readonly message: string }
  | { readonly _tag: "Protocol"; readonly message: string }
  | { readonly _tag: "Closed" }

export interface RpcClient {
  call<M extends MethodName>(method: M, params: Methods[M]["params"]): Promise<Result<Methods[M]["result"], RpcError>>
}

function settle<M extends MethodName>(method: M, response: RpcResponse): Result<Methods[M]["result"], RpcError> {
  if (response._tag === "Err") return err({ _tag: "Remote", code: response.error.code, message: response.error.message })
  const decoded = resultDecoders[method](response.result)
  return decoded.ok ? decoded : err({ _tag: "Protocol", message: `bad ${method} result: ${decoded.error}` })
}

export function createClient(duplex: Duplex): RpcClient {
  let nextId = 1
  let closed = false
  const pending = new Map<number, { readonly reply: (response: RpcResponse) => void; readonly hangUp: () => void }>()

  void (async () => {
    for await (const line of lines(duplex.incoming)) {
      const response = decodeResponse(line)
      if (!response.ok || response.value.id === null) continue
      const waiting = pending.get(response.value.id)
      pending.delete(response.value.id)
      waiting?.reply(response.value)
    }
    closed = true
    for (const waiting of pending.values()) waiting.hangUp()
    pending.clear()
  })()

  return {
    call<M extends MethodName>(method: M, params: Methods[M]["params"]): Promise<Result<Methods[M]["result"], RpcError>> {
      return new Promise((resolve) => {
        if (closed) return resolve(err({ _tag: "Closed" }))
        const id = nextId++
        pending.set(id, {
          reply: (response) => resolve(settle(method, response)),
          hangUp: () => resolve(err({ _tag: "Closed" })),
        })
        duplex.write(encodeRequest(id, method, params))
      })
    },
  }
}


export type Handlers = { readonly [M in MethodName]: (params: Methods[M]["params"]) => Promise<Methods[M]["result"]> }

const isMethod = (name: string): name is MethodName => Object.hasOwn(paramDecoders, name)

async function invoke<M extends MethodName>(handlers: Handlers, method: M, id: number, params: unknown): Promise<string> {
  const decoded = paramDecoders[method](params)
  if (!decoded.ok) return encodeError(id, ErrorCode.invalidParams, `Invalid params: ${decoded.error}`)
  try {
    return encodeResult(id, await handlers[method](decoded.value))
  } catch (cause) {
    if (cause instanceof RpcFailure) return encodeError(id, cause.code, cause.message)
    return encodeError(id, ErrorCode.internal, "Internal error")
  }
}

export async function dispatch(handlers: Handlers, line: string): Promise<string> {
  let json: unknown
  try {
    json = JSON.parse(line)
  } catch {
    return encodeError(null, ErrorCode.parse, "Parse error")
  }
  if (!isRecord(json) || json["jsonrpc"] !== "2.0" || typeof json["method"] !== "string") {
    return encodeError(isRecord(json) && isInt(json["id"]) ? json["id"] : null, ErrorCode.invalidRequest, "Invalid Request")
  }
  const id = json["id"]
  if (!isInt(id)) return encodeError(null, ErrorCode.invalidRequest, "Invalid Request")
  const method = json["method"]
  if (!isMethod(method)) return encodeError(id, ErrorCode.methodNotFound, `Method not found: ${method}`)
  return invoke(handlers, method, id, json["params"])
}

export async function serve(handlers: Handlers, duplex: Duplex): Promise<void> {
  for await (const line of lines(duplex.incoming)) {
    if (line.trim() === "") continue
    duplex.write(await dispatch(handlers, line))
  }
}
