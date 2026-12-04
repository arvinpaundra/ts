// Relay's worker loop. It takes jobs from a queue, notifies upstream about each one, saves the
// outcome in a store and acknowledges the job. It holds two resources while it runs, a lease
// (only one worker may run) and a store connection, and both must be released on every way out:
// queue empty, shutdown, or a fatal error. Everything above runWorker is given and correct.
//
// Rules:
// - runWorker(deps, signal): if signal is already aborted, return ok({ processed: 0, failed: 0 })
//   at once without acquiring anything.
// - Otherwise acquire the lease with deps.leases.acquire("worker"), then open the store with
//   deps.store.open(). Use `await using` for both, in that order, so they close in reverse.
// - Loop: stop when the signal is aborted (check before each take) or when takeJob gives null.
//   An error from takeJob ends the worker: return it as an err.
// - For each job call handleJob(deps, job, signal), then:
//     success          -> conn.save(job.id, "done", now), ackJob, processed++
//     InvalidPayload   -> conn.save(job.id, "invalid", now), ackJob (a bad job must not come back), failed++
//     NotifyFailed     -> conn.save(job.id, `notify-failed:<status>`, now), no ack (the queue redelivers), failed++
//   `now` is deps.clock.now(). Log `done <id>`, `invalid <id>` or `notify-failed <id>` with logger.info.
//   An error from ackJob is fatal: return it as an err.
// - A job already in progress finishes even if the signal aborts meanwhile; the loop just does not start another.
// - Return ok({ processed, failed }).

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
  const taken = await takeJob(deps, signal)
  if (!taken.ok || taken.value === null) return ok({ processed: 0, failed: 0 })
  const handled = await handleJob(deps, taken.value, signal)
  return ok({ processed: handled.ok ? 1 : 0, failed: handled.ok ? 0 : 1 })
}
