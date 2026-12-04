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

export interface Reader<out T> {
  readonly get: (id: string) => T | undefined
}
export interface Writer<in T> {
  readonly put: (item: T) => void
}
export interface Repo<T> extends Reader<T>, Writer<T> {}

export function memoryRepo<T extends { readonly id: string }>(): Repo<T> {
  const items = new Map<string, T>()
  return {
    get: (id) => items.get(id),
    put: (item) => {
      items.set(item.id, item)
    },
  }
}

export function markQueued(reader: Reader<Job>, writer: Writer<QueuedJob>, id: string, at: number): boolean {
  const job = reader.get(id)
  if (job === undefined) return false
  writer.put({ ...job, queuedAt: at })
  return true
}

export interface Publisher<in E> {
  readonly publish: (event: E) => void
}
export interface Events<out E> {
  readonly subscribe: (handler: (event: E) => void) => void
}
export interface Bus<E> extends Publisher<E>, Events<E> {}

export function makeBus<E>(): Bus<E> {
  const handlers: Array<(event: E) => void> = []
  return {
    subscribe: (handler) => {
      handlers.push(handler)
    },
    publish: (event) => {
      for (const handler of handlers) handler(event)
    },
  }
}

export function forward<E>(from: Events<E>, to: Publisher<E>): void {
  from.subscribe((event) => to.publish(event))
}
