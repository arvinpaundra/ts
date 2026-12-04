
export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface Job {
  readonly id: string
  readonly kind: string
  readonly payload: string
  readonly attempt: number
}

export class QueueUnavailable extends Error {
  readonly _tag = "QueueUnavailable"
}
export class NotifyFailed extends Error {
  readonly _tag = "NotifyFailed"
  constructor(readonly status: number) {
    super(`notify failed: ${status}`)
  }
}
export class InvalidPayload extends Error {
  readonly _tag = "InvalidPayload"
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
export interface Lease extends AsyncDisposable {
  readonly name: string
}
export interface LeasePort {
  readonly leases: { acquire(name: string): Promise<Lease> }
}
export interface StoreConn extends AsyncDisposable {
  save(jobId: string, outcome: string, at: number): Promise<void>
}
export interface StorePort {
  readonly store: { open(): Promise<StoreConn> }
}

export type WorkerDeps = QueuePort & ClockPort & LoggerPort & NotifyPort & LeasePort & StorePort
export interface Summary {
  readonly processed: number
  readonly failed: number
}

export async function handleJob(
  deps: NotifyPort,
  job: Job,
  signal: AbortSignal,
): Promise<Result<void, InvalidPayload | NotifyFailed>> {
  let text: unknown
  try {
    const data: unknown = JSON.parse(job.payload)
    text = typeof data === "object" && data !== null && "text" in data ? data.text : undefined
  } catch {
    text = undefined
  }
  if (typeof text !== "string") return err(new InvalidPayload(`bad payload for ${job.id}`))
  return deps.notify.send(text, signal)
}

export async function takeJob(deps: QueuePort, signal: AbortSignal): Promise<Result<Job | null, QueueUnavailable>> {
  try {
    return ok(await deps.queue.take(signal))
  } catch {
    return err(new QueueUnavailable("take failed"))
  }
}
export async function ackJob(deps: QueuePort, id: string): Promise<Result<void, QueueUnavailable>> {
  try {
    await deps.queue.ack(id)
    return ok(undefined)
  } catch {
    return err(new QueueUnavailable(`ack failed for ${id}`))
  }
}

export async function runWorker(
  deps: WorkerDeps,
  signal: AbortSignal,
): Promise<Result<Summary, QueueUnavailable>> {
  if (signal.aborted) return ok({ processed: 0, failed: 0 })
  await using _lease = await deps.leases.acquire("worker")
  await using conn = await deps.store.open()

  let processed = 0
  let failed = 0
  while (!signal.aborted) {
    const taken = await takeJob(deps, signal)
    if (!taken.ok) return taken
    const job = taken.value
    if (job === null) break

    const handled = await handleJob(deps, job, signal)
    const now = deps.clock.now()
    if (handled.ok) {
      await conn.save(job.id, "done", now)
      deps.logger.info(`done ${job.id}`)
      processed++
    } else if (handled.error._tag === "InvalidPayload") {
      await conn.save(job.id, "invalid", now)
      deps.logger.info(`invalid ${job.id}`)
      failed++
    } else {
      await conn.save(job.id, `notify-failed:${handled.error.status}`, now)
      deps.logger.info(`notify-failed ${job.id}`)
      failed++
      continue
    }
    const acked = await ackJob(deps, job.id)
    if (!acked.ok) return acked
  }
  return ok({ processed, failed })
}
