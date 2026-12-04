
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

function parseText(payload: string): string | null {
  try {
    const data: unknown = JSON.parse(payload)
    if (typeof data === "object" && data !== null && "text" in data && typeof data.text === "string") {
      return data.text
    }
  } catch {
  }
  return null
}

export async function handleJob(
  deps: QueuePort & NotifyPort,
  job: Job,
  signal: AbortSignal,
): Promise<Result<void, HandleError>> {
  const text = parseText(job.payload)
  if (text === null) return err(new InvalidPayload(`bad payload for ${job.id}`))
  const sent = await deps.notify.send(text, signal)
  if (!sent.ok) return sent
  try {
    await deps.queue.ack(job.id)
  } catch {
    return err(new QueueUnavailable(`ack failed for ${job.id}`))
  }
  return ok(undefined)
}

export async function recoverNotify(
  run: () => Promise<Result<void, HandleError>>,
  retries: number,
): Promise<Result<void, Exclude<HandleError, { _tag: "NotifyFailed" }> | Requeue>> {
  for (let tries = 0; ; tries++) {
    const result = await run()
    if (result.ok) return result
    const e = result.error
    if (e._tag !== "NotifyFailed") return err(e)
    if (e.status < 500) return err(new InvalidPayload(`rejected ${e.status}`))
    if (tries >= retries) return err(new Requeue(`notify ${e.status}`))
  }
}

export function toHttpStatus(e: AppError): number {
  switch (e._tag) {
    case "InvalidPayload":
      return 422
    case "NotifyFailed":
      return 502
    case "QueueUnavailable":
      return 503
    case "Requeue":
      return 202
    default: {
      const unreachable: never = e
      return unreachable
    }
  }
}
