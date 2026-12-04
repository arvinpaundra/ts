// Relay's type-checking got slower after M4. Two causes are in this file: the dependency bag is
// an intersection of four ports that every function re-resolves, and Paths<T> (dotted config keys)
// recurses with no limit, so a self-referential type like Node is rejected as circular.
// Refactor the TYPES without changing what they accept.
//
// Rules:
// - Deps must stay equivalent to the four ports together, but be declared as an interface that extends them.
// - Paths<T> stops after 3 segments. Use a counter tuple as a second parameter that grows by
//   one element per level: `[...Depth, unknown]`, and stop when `Depth["length"]` is 3.
// - pathsOf(value, maxDepth = 3) lists dotted paths in depth-first order: a key, then its children.
//   It stops at maxDepth segments, so a cyclic object does not loop forever.
// - depNames(deps) returns the dependency keys sorted alphabetically.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }

export interface Job {
  readonly id: string
  readonly kind: string
  readonly payload: string
  readonly attempt: number
}
export class NotifyFailed extends Error {
  readonly _tag = "NotifyFailed"
  constructor(readonly status: number) {
    super(`notify failed: ${status}`)
  }
}

export interface QueuePort {
  readonly queue: { take(signal: AbortSignal): Promise<Job | null>; ack(id: string): Promise<void> }
}
export interface ClockPort {
  readonly clock: { now(): number }
}
export interface LoggerPort {
  readonly logger: { info(msg: string): void; error(msg: string): void }
}
export interface NotifyPort {
  readonly notify: { send(text: string, signal: AbortSignal): Promise<Result<void, NotifyFailed>> }
}

export type Deps = QueuePort & ClockPort & LoggerPort & NotifyPort

export type Paths<T> = T extends object
  ? { [K in keyof T & string]: K | `${K}.${Paths<T[K]>}` }[keyof T & string]
  : never

export function pathsOf(value: object, maxDepth: number = 3): string[] {
  return []
}

export function depNames(deps: Deps): string[] {
  return Object.keys(deps)
}
