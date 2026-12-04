// tsbox has no daemon. Each container gets its own small monitor process that owns the child, writes
// its output to a log file and answers questions on a Unix socket. monitor.ts (the shell, given: copy it
// unchanged) does the I/O. You write the pure decisions it calls. The first draft kept the container
// state in a plain `let` that any code could overwrite: a late "exited" event for a container that had
// already been restarted marked the new one dead, and `tsbox ps` showed a running container as Exited.
//
// Rules:
// - transition(state, event) returns Result. Allowed, and nothing else:
//     Created + Started{pid, at}   -> Running{pid, startedAt: at}
//     Created + SpawnFailed{at}    -> Exited{code: 127, finishedAt: at}
//     Running + Exited{code, at}   -> Exited{code, finishedAt: at}
//   every other pair is the error `cannot apply <event tag> in state <state tag>`. Exited is final.
// - frameLines(carry, chunk): text arrives in arbitrary chunks. Join carry + chunk, return the complete
//   lines (without "\n", and without a trailing "\r") and the unfinished rest as the new carry.
//   flushLine(carry) is [] for "" and [carry] otherwise (output without a final newline).
// - formatLogLine(at, stream, line) = "<ISO time> <stdout|stderr> <line>". parseLogLine reverses it and
//   returns the error `bad log line: <text>` for anything else (unknown stream, bad time, no fields).
// - checkSocketPath(path): the path must be absolute ("socket path must be absolute") and at most 103
//   UTF-8 bytes: `socket path too long (<bytes> bytes, max 103): <path>`.
// - encodeState(state) is JSON plus "\n". parseState(line) parses JSON ("state: invalid json") and
//   decodeState checks `unknown`: "state: expected object", "state._tag: expected Created, Running or
//   Exited", and `state.<field>: expected number` for pid, startedAt, code, finishedAt (in that order).
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

export type ContainerState =
  | { readonly _tag: "Created" }
  | { readonly _tag: "Running"; readonly pid: number; readonly startedAt: number }
  | { readonly _tag: "Exited"; readonly code: number; readonly finishedAt: number }

export type MonitorEvent =
  | { readonly _tag: "Started"; readonly pid: number; readonly at: number }
  | { readonly _tag: "SpawnFailed"; readonly at: number }
  | { readonly _tag: "Exited"; readonly code: number; readonly at: number }

export function transition(state: ContainerState, event: MonitorEvent): Result<ContainerState, string> {
  switch (event._tag) {
    case "Started":
      return { ok: true, value: { _tag: "Running", pid: event.pid, startedAt: event.at } }
    case "SpawnFailed":
      return { ok: true, value: { _tag: "Exited", code: 1, finishedAt: event.at } }
    case "Exited":
      return { ok: true, value: { _tag: "Exited", code: event.code, finishedAt: event.at } }
  }
}

export interface Framed {
  readonly lines: readonly string[]
  readonly carry: string
}

export function frameLines(_carry: string, chunk: string): Framed {
  return { lines: chunk.split("\n"), carry: "" }
}

export const flushLine = (_carry: string): readonly string[] => []

export type Stream = "stdout" | "stderr"

export interface LogRecord {
  readonly at: number
  readonly stream: Stream
  readonly line: string
}

export const formatLogLine = (at: number, stream: Stream, line: string): string => `${at} ${stream} ${line}`

export function parseLogLine(text: string): Result<LogRecord, string> {
  const [at, stream, ...line] = text.split(" ")
  return { ok: true, value: { at: Number(at), stream: stream === "stderr" ? "stderr" : "stdout", line: line.join(" ") } }
}

export const MAX_SOCKET_PATH_BYTES = 103

export function checkSocketPath(path: string): Result<string, string> {
  return { ok: true, value: path }
}

export const encodeState = (state: ContainerState): string => JSON.stringify(state)

export function decodeState(input: unknown): Result<ContainerState, string> {
  return { ok: true, value: input as ContainerState }
}

export function parseState(line: string): Result<ContainerState, string> {
  return decodeState(JSON.parse(line))
}
