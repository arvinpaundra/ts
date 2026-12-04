// Relay keeps jobs in a repo. markQueued reads a Job and stores it as a QueuedJob, and an event bus
// carries JobEvents. Today every service is one interface with method syntax, so the compiler
// accepts wiring that is unsafe (a Repo<QueuedJob> passed as a Repo<Job>) and the narrow arguments
// markQueued really needs are not expressed. Split the interfaces and state the variance.
//
// Rules:
// - Reader<T> has only `get`, Writer<T> has only `put`; Repo<T> extends both. Use property syntax.
// - Reader is a producer: annotate `out`. Writer is a consumer: annotate `in`.
// - markQueued takes a Reader<Job> and a Writer<QueuedJob>, not two full repos.
//   It returns false when the id is unknown, otherwise it puts { ...job, queuedAt: at } and returns true.
// - Publisher<E> has only `publish` (in). Events<E> has only `subscribe` (out). Bus<E> extends both.
// - makeBus: publish calls every subscribed handler, in subscription order.
// - forward(from, to) publishes every event of `from` to `to`.

export interface Job {
  readonly id: string
  readonly kind: string
  readonly payload: string
  readonly attempt: number
}
export interface QueuedJob extends Job {
  readonly queuedAt: number
}

export interface JobStarted {
  readonly _tag: "JobStarted"
  readonly jobId: string
}
export interface JobFailed {
  readonly _tag: "JobFailed"
  readonly jobId: string
  readonly reason: string
}
export type JobEvent = JobStarted | JobFailed

export interface Repo<T> {
  get(id: string): T | undefined
  put(item: T): void
}

export function memoryRepo<T extends { readonly id: string }>(): Repo<T> {
  const items = new Map<string, T>()
  return {
    get: (id) => items.get(id),
    put: (item) => {
      items.set(item.id, item)
    },
  }
}

export function markQueued(reader: Repo<Job>, writer: Repo<QueuedJob>, id: string, at: number): boolean {
  return false
}

export interface Bus<E> {
  publish(event: E): void
  subscribe(handler: (event: E) => void): void
}

export function makeBus<E>(): Bus<E> {
  const handlers: Array<(event: E) => void> = []
  return {
    subscribe: (handler) => {
      handlers.push(handler)
    },
    publish: (event) => {
    },
  }
}

export function forward<E>(from: Bus<E>, to: Bus<E>): void {
}
