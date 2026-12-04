// tsbox talks to each container's monitor over a Unix socket: `tsbox ps`, `tsbox logs`, `tsbox stop`. The
// first draft sent bare JSON with no framing and no ids, and trusted whatever came back: a monitor that
// answered `stop` with { "stopped": "yes" } made the CLI print "stopped: yes" and exit 0, and two `ps`
// calls in flight swapped their answers. pipe.ts (given: copy it unchanged) is an in-memory socket.
// Rules (JSON-RPC 2.0, one message per line, "\n" ends a message):
// - encodeRequest(id, method, params) = JSON { jsonrpc: "2.0", id, method, params } + "\n", and `params`
//   must match the method table (a wrong method or params is a COMPILE error).
// - paramDecoders / resultDecoders check `unknown` against the table: "params: expected object",
//   `params.<field>: expected string|integer|boolean`, "result: expected array|object",
//   `result[<i>]: ...`, `result[<i>].status: expected created, running or exited`.
// - decodeResponse(line) parses `unknown`: errors "invalid json", "response: expected object",
//   `response.jsonrpc: expected "2.0"`, "response.id: expected integer or null",
//   "response: expected exactly one of result and error", "response.id: expected integer" (a result
//   with a null id), "response.error: expected { code: integer, message: string }".
// - lines(chunks): join chunks, yield complete lines (strip "\r"), drop a partial line at the end.
// - the client matches each response to its call BY ID (answers may arrive out of order), checks the
//   result with resultDecoders (a bad shape is { _tag: "Protocol", message: `bad <method> result: <why>` }),
//   turns an error response into { _tag: "Remote", code, message }, and resolves every waiting call
//   (and every later call) with { _tag: "Closed" } when the connection ends.
// - dispatch(handlers, line) never throws; it returns one response line: -32700 "Parse error" (id null),
//   -32600 "Invalid Request" (id of the request if it has one), -32601 `Method not found: <name>` (own
//   method names only), -32602 `Invalid params: <why>` (paramDecoders), a handler's RpcFailure as its own
//   code and message, any other throw as -32603 "Internal error" (never the cause).
// - serve(handlers, duplex) answers requests one at a time until the peer hangs up; blank lines are ignored.
import type { Duplex } from "./pipe.ts"

export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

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

export const paramDecoders: { readonly [M in MethodName]: Decoder<Methods[M]["params"]> } = {
  ps: (input) => ({ ok: true, value: input as Methods["ps"]["params"] }),
  logs: (input) => ({ ok: true, value: input as Methods["logs"]["params"] }),
  stop: (input) => ({ ok: true, value: input as Methods["stop"]["params"] }),
}

export const resultDecoders: { readonly [M in MethodName]: Decoder<Methods[M]["result"]> } = {
  ps: (input) => ({ ok: true, value: input as Methods["ps"]["result"] }),
  logs: (input) => ({ ok: true, value: input as Methods["logs"]["result"] }),
  stop: (input) => ({ ok: true, value: input as Methods["stop"]["result"] }),
}

export function encodeRequest<M extends MethodName>(id: number, method: M, params: Methods[M]["params"]): string {
  return JSON.stringify({ id, method, params })
}

export const encodeResult = (id: number, result: unknown): string => `${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`

export const encodeError = (id: number | null, code: number, message: string): string =>
  `${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`

export type RpcResponse =
  | { readonly _tag: "Ok"; readonly id: number; readonly result: unknown }
  | { readonly _tag: "Err"; readonly id: number | null; readonly error: { readonly code: number; readonly message: string } }

export function decodeResponse(line: string): Result<RpcResponse, string> {
  const json = JSON.parse(line)
  return { ok: true, value: { _tag: "Ok", id: json.id, result: json.result } }
}

export async function* lines(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  for await (const chunk of chunks) yield chunk
}

export type RpcError =
  | { readonly _tag: "Remote"; readonly code: number; readonly message: string }
  | { readonly _tag: "Protocol"; readonly message: string }
  | { readonly _tag: "Closed" }

export interface RpcClient {
  call<M extends MethodName>(method: M, params: Methods[M]["params"]): Promise<Result<Methods[M]["result"], RpcError>>
}

export function createClient(duplex: Duplex): RpcClient {
  const waiting: Array<(value: unknown) => void> = []
  void (async () => {
    for await (const line of lines(duplex.incoming)) waiting.shift()?.(JSON.parse(line).result)
  })()
  return {
    call(method, params) {
      return new Promise((resolve) => {
        waiting.push((value) => resolve({ ok: true, value: value as never }))
        duplex.write(encodeRequest(1, method, params))
      })
    },
  }
}

export type Handlers = { readonly [M in MethodName]: (params: Methods[M]["params"]) => Promise<Methods[M]["result"]> }

export async function dispatch(handlers: Handlers, line: string): Promise<string> {
  const request = JSON.parse(line)
  const result = await handlers[request.method as MethodName](request.params)
  return encodeResult(request.id, result)
}

export async function serve(handlers: Handlers, duplex: Duplex): Promise<void> {
  for await (const line of lines(duplex.incoming)) duplex.write(await dispatch(handlers, line))
}
