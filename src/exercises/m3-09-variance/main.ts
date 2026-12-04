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
  readonly onEvent: (e: JobEvent) => void
}

export interface Sink<in T> {
  readonly push: (value: T) => void
}
export interface Source<out T> {
  readonly next: () => T
}

export function collect(started: readonly JobStarted[]): readonly JobEvent[] {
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
