// Relay's worker polls an upstream API for a job result and sleeps between polls. On shutdown the worker
// aborts one AbortSignal and every layer must stop promptly: no waiting out a 30 second sleep, no timer
// left running, and no exception for a normal stop. Stopping is returned as a value: Aborted.
//
// Rules:
// - Aborted is a tagged result error: `_tag = "Aborted"` and the `reason` of the signal.
// - PollExhausted is tagged `_tag = "PollExhausted"` and carries `attempts`.
// - `schedule(ms, fn)` starts a timer and returns a function that cancels it. Tests pass a fake, so
//   nothing here may call setTimeout itself.
// - sleep(ms, signal, schedule) resolves ok(undefined) when the timer fires. If the signal is already
//   aborted it returns err(Aborted) at once and never calls schedule. If the signal aborts while waiting
//   it cancels the timer and returns err(Aborted) with signal.reason.
// - sleep removes its abort listener once the timer fires, so a long-lived signal does not collect listeners.
// - poll calls check(signal) up to `attempts` times. A non-null value is returned as ok(value).
//   Between two checks it waits with sleep(intervalMs, ...). It never sleeps after the last attempt.
// - If every attempt returns null the result is err(PollExhausted).
// - poll returns err(Aborted) when the signal is aborted before a check, while sleeping, or when check
//   itself rejects while the signal is aborted. A rejection with the signal not aborted is rethrown.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export class Aborted {
  readonly _tag = "Aborted"
  constructor(readonly reason: unknown) {}
}

export class PollExhausted {
  readonly _tag = "PollExhausted"
  constructor(readonly attempts: number) {}
}

export type Schedule = (ms: number, fn: () => void) => () => void

export interface PollOptions<T> {
  readonly check: (signal: AbortSignal) => Promise<T | null>
  readonly intervalMs: number
  readonly attempts: number
  readonly signal: AbortSignal
  readonly schedule: Schedule
}

export function sleep(ms: number, signal: AbortSignal, schedule: Schedule): Promise<Result<void, Aborted>> {
  return new Promise((resolve) => {
    schedule(ms, () => resolve(ok(undefined)))
  })
}

export async function poll<T>(options: PollOptions<T>): Promise<Result<T, Aborted | PollExhausted>> {
  const { check, intervalMs, attempts, signal, schedule } = options
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const value = await check(signal)
    if (value !== null) return ok(value)
    await sleep(intervalMs, signal, schedule)
  }
  return err(new Aborted(undefined))
}
