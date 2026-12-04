// Relay handles a job in three steps: parse its payload, notify upstream, acknowledge it on the
// queue. Each step fails in its own way, and the failure should be visible in the signature.
// Write the handler, a recovery layer for flaky notifications, and the HTTP mapping.
//
// Rules:
// - The payload is JSON of the form {"text": "..."}. handleJob(deps, job, signal) parses it first.
//   Bad JSON or a missing/non-string text is err(new InvalidPayload(`bad payload for <job.id>`)).
//   Nothing is sent or acknowledged in that case.
// - Then it calls notify.send(text, signal). If that fails, return the NotifyFailed as is, without acknowledging.
// - Then it calls queue.ack(job.id). If ack throws, return err(new QueueUnavailable(`ack failed for <job.id>`)).
//   Otherwise return ok(undefined).
// - recoverNotify(run, retries) calls run(). A NotifyFailed with status 500 or more is retried, up to
//   `retries` extra calls (no sleeping here). If it still fails, return err(new Requeue(`notify <status>`)).
//   A NotifyFailed below 500 means upstream rejected our message: return err(new InvalidPayload(`rejected <status>`)).
//   Any other error, and any success, is returned unchanged. The return type no longer contains NotifyFailed.
// - toHttpStatus(e) maps InvalidPayload to 422, NotifyFailed to 502, QueueUnavailable to 503 and Requeue to 202.
//   It must be exhaustive: adding a new error to AppError has to be a compile error here.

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
export class Requeue extends Error {
  readonly _tag = "Requeue"
}

export interface QueuePort {
  readonly queue: { ack(id: string): Promise<void> }
}
export interface NotifyPort {
  readonly notify: { send(text: string, signal: AbortSignal): Promise<Result<void, NotifyFailed>> }
}

export type HandleError = InvalidPayload | NotifyFailed | QueueUnavailable
export type AppError = HandleError | Requeue

export async function handleJob(
  _deps: QueuePort & NotifyPort,
  _job: Job,
  _signal: AbortSignal,
): Promise<Result<void, HandleError>> {
  return ok(undefined)
}

export async function recoverNotify(
  run: () => Promise<Result<void, HandleError>>,
  _retries: number,
): Promise<Result<void, HandleError | Requeue>> {
  return run()
}

export function toHttpStatus(_e: AppError): number {
  return 500
}
