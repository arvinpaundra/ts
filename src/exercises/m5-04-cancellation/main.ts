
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
  if (signal.aborted) return Promise.resolve(err(new Aborted(signal.reason)))
  return new Promise((resolve) => {
    const onAbort = () => {
      cancel()
      resolve(err(new Aborted(signal.reason)))
    }
    signal.addEventListener("abort", onAbort, { once: true })
    const cancel = schedule(ms, () => {
      signal.removeEventListener("abort", onAbort)
      resolve(ok(undefined))
    })
  })
}

export async function poll<T>(options: PollOptions<T>): Promise<Result<T, Aborted | PollExhausted>> {
  const { check, intervalMs, attempts, signal, schedule } = options
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (signal.aborted) return err(new Aborted(signal.reason))
    let value: T | null
    try {
      value = await check(signal)
    } catch (error) {
      if (signal.aborted) return err(new Aborted(signal.reason))
      throw error
    }
    if (value !== null) return ok(value)
    if (attempt < attempts) {
      const slept = await sleep(intervalMs, signal, schedule)
      if (!slept.ok) return slept
    }
  }
  return err(new PollExhausted(attempts))
}
