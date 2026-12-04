export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export type ContainerState =
  | { readonly _tag: "Created" }
  | { readonly _tag: "Running"; readonly pid: number; readonly startedAt: number }
  | { readonly _tag: "Exited"; readonly code: number; readonly finishedAt: number }

export type MonitorEvent =
  | { readonly _tag: "Started"; readonly pid: number; readonly at: number }
  | { readonly _tag: "SpawnFailed"; readonly at: number }
  | { readonly _tag: "Exited"; readonly code: number; readonly at: number }

export function transition(state: ContainerState, event: MonitorEvent): Result<ContainerState, string> {
  if (state._tag === "Created" && event._tag === "Started") {
    return ok({ _tag: "Running", pid: event.pid, startedAt: event.at })
  }
  if (state._tag === "Created" && event._tag === "SpawnFailed") {
    return ok({ _tag: "Exited", code: 127, finishedAt: event.at })
  }
  if (state._tag === "Running" && event._tag === "Exited") {
    return ok({ _tag: "Exited", code: event.code, finishedAt: event.at })
  }
  return err(`cannot apply ${event._tag} in state ${state._tag}`)
}


export interface Framed {
  readonly lines: readonly string[]
  readonly carry: string
}

export function frameLines(carry: string, chunk: string): Framed {
  const parts = (carry + chunk).split("\n")
  const rest = parts.pop() ?? ""
  return { lines: parts.map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line)), carry: rest }
}

export const flushLine = (carry: string): readonly string[] => (carry === "" ? [] : [carry])

export type Stream = "stdout" | "stderr"

export interface LogRecord {
  readonly at: number
  readonly stream: Stream
  readonly line: string
}

export const formatLogLine = (at: number, stream: Stream, line: string): string =>
  `${new Date(at).toISOString()} ${stream} ${line}`

export function parseLogLine(text: string): Result<LogRecord, string> {
  const match = /^(\S+) (stdout|stderr) (.*)$/s.exec(text)
  const [, stamp, stream, line] = match ?? []
  const at = stamp === undefined ? Number.NaN : Date.parse(stamp)
  if (stamp === undefined || (stream !== "stdout" && stream !== "stderr") || line === undefined || Number.isNaN(at)) {
    return err(`bad log line: ${text}`)
  }
  return ok({ at, stream, line })
}


export const MAX_SOCKET_PATH_BYTES = 103

export function checkSocketPath(path: string): Result<string, string> {
  if (!path.startsWith("/")) return err("socket path must be absolute")
  const bytes = new TextEncoder().encode(path).length
  if (bytes > MAX_SOCKET_PATH_BYTES) return err(`socket path too long (${bytes} bytes, max ${MAX_SOCKET_PATH_BYTES}): ${path}`)
  return ok(path)
}

export const encodeState = (state: ContainerState): string => `${JSON.stringify(state)}\n`

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function field(record: Readonly<Record<string, unknown>>, name: string): Result<number, string> {
  const value = record[name]
  return typeof value === "number" && Number.isFinite(value) ? ok(value) : err(`state.${name}: expected number`)
}

export function decodeState(input: unknown): Result<ContainerState, string> {
  if (!isRecord(input)) return err("state: expected object")
  switch (input["_tag"]) {
    case "Created":
      return ok({ _tag: "Created" })
    case "Running": {
      const pid = field(input, "pid")
      if (!pid.ok) return pid
      const startedAt = field(input, "startedAt")
      if (!startedAt.ok) return startedAt
      return ok({ _tag: "Running", pid: pid.value, startedAt: startedAt.value })
    }
    case "Exited": {
      const code = field(input, "code")
      if (!code.ok) return code
      const finishedAt = field(input, "finishedAt")
      if (!finishedAt.ok) return finishedAt
      return ok({ _tag: "Exited", code: code.value, finishedAt: finishedAt.value })
    }
    default:
      return err("state._tag: expected Created, Running or Exited")
  }
}

export function parseState(line: string): Result<ContainerState, string> {
  let json: unknown
  try {
    json = JSON.parse(line)
  } catch {
    return err("state: invalid json")
  }
  return decodeState(json)
}
