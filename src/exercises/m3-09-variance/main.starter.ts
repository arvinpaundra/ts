// Relay routes job events to handlers. Three places let a wrong type slip through: a handler that only
// understands JobStarted is accepted where any JobEvent can arrive, a mutable JobStarted[] is used as
// a JobEvent[] (someone can push a JobFailed into it), and Sink<T> does not say which way it varies.
// Fix the types so the unsafe assignments in the tests stop compiling.
//
// Rules:
// - Handlers.onEvent must be checked strictly: a handler typed (e: JobStarted) => void is not a Handlers.
// - collect(started) returns the same events as a read-only list of JobEvent. It may not be mutable.
// - Sink<T> is a consumer (contravariant): annotate it `in`. Source<T> is a producer: annotate it `out`.
// - forStarted(handle) returns Handlers that call `handle` only for JobStarted events.
// - dispatch(handlers, events) calls every handler for every event, in order, and returns the number of calls.

export interface JobStarted {
  readonly _tag: "JobStarted"
  readonly jobId: string
  readonly worker: string
}
export interface JobFailed {
  readonly _tag: "JobFailed"
  readonly jobId: string
  readonly reason: string
}
export type JobEvent = JobStarted | JobFailed

export interface Handlers {
  onEvent(e: JobEvent): void
}

export interface Sink<T> {
  push(value: T): void
}
export interface Source<T> {
  next(): T
}

export function collect(started: JobStarted[]): JobEvent[] {
  return started
}

export function forStarted(handle: (e: JobStarted) => void): Handlers {
  return {
    onEvent: (e) => {
      if (e._tag === "JobStarted") handle(e)
    },
  }
}

export function dispatch(handlers: readonly Handlers[], events: readonly JobEvent[]): number {
  let calls = 0
  for (const event of events) {
    for (const handler of handlers) {
      handler.onEvent(event)
      calls++
    }
  }
  return calls
}
