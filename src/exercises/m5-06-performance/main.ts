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

export interface Deps extends QueuePort, ClockPort, LoggerPort, NotifyPort {}

export type Paths<T, Depth extends readonly unknown[] = []> = Depth["length"] extends 3
  ? never
  : T extends object
    ? { [K in keyof T & string]: K | `${K}.${Paths<T[K], [...Depth, unknown]>}` }[keyof T & string]
    : never

export function pathsOf(value: object, maxDepth: number = 3): string[] {
  if (maxDepth <= 0) return []
  const out: string[] = []
  for (const [key, child] of Object.entries(value)) {
    out.push(key)
    if (typeof child === "object" && child !== null) {
      for (const rest of pathsOf(child, maxDepth - 1)) out.push(`${key}.${rest}`)
    }
  }
  return out
}

export function depNames(deps: Deps): string[] {
  return Object.keys(deps).sort()
}
