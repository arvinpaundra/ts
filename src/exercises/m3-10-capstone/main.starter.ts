// Relay sends notifications through an upstream "notifier" service that is slow and flaky.
// Wrap one `send` function in a client that times out each attempt, retries with exponential
// backoff, reports what it does as events, and never throws: `call` returns a Result.
// The starter's `call` sends once, with no timeout and no retry, and `on` is missing.
// Everything above createClient is given and correct.
//
// Rules:
// - createClient({ send, timeoutMs, attempts, baseDelayMs, sleep }) returns { call, on }.
//   Req and Res are inferred from `send`.
// - call(req) makes up to `attempts` calls to send(req) in total. Each attempt is wrapped in
//   withTimeout(..., timeoutMs). A timeout counts as a failed attempt.
// - Before each attempt it emits "attempt" with { attempt } (1, 2, 3, ...).
// - On the first success it returns ok(value) and stops.
// - After a failed attempt that is not the last, it computes delay = baseDelayMs * 2 ** (attempt - 1),
//   emits "retry" with { attempt, delayMs: delay, error } (error is the failure's message,
//   or String(failure) when it is not an Error), then calls sleep(delay).
// - After the last attempt fails it emits "gaveUp" with { attempts } and returns
//   err(new ExhaustedError(attempts, lastError)). It does not sleep after the last attempt.
// - call never rejects, whatever send does.
// - on(name, listener) subscribes and returns a function that unsubscribes. The listener's payload
//   type depends on the event name.

export type Result<A, E = Error> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export class TimeoutError extends Error {
  readonly _tag = "TimeoutError"
  readonly ms: number
  constructor(ms: number) {
    super(`timed out after ${ms}ms`)
    this.name = "TimeoutError"
    this.ms = ms
  }
}

export class ExhaustedError extends Error {
  readonly _tag = "ExhaustedError"
  readonly attempts: number
  constructor(attempts: number, cause: unknown) {
    super(`gave up after ${attempts} attempts`, { cause })
    this.name = "ExhaustedError"
    this.attempts = attempts
  }
}

export type ClientError = TimeoutError | ExhaustedError

export type ClientEvents = {
  attempt: { attempt: number }
  retry: { attempt: number; delayMs: number; error: string }
  gaveUp: { attempts: number }
}

export function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms)
  })
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer))
}

export function createEmitter<Events>() {
  const listeners: { [K in keyof Events]?: Set<(payload: Events[K]) => void> } = {}
  return {
    on<K extends keyof Events>(name: K, listener: (payload: Events[K]) => void): () => void {
      const set = listeners[name] ?? new Set<(payload: Events[K]) => void>()
      listeners[name] = set
      set.add(listener)
      return () => void set.delete(listener)
    },
    emit<K extends keyof Events>(name: K, payload: Events[K]): void {
      for (const listener of listeners[name] ?? []) listener(payload)
    },
  }
}

export function createClient<Req, Res>(options: {
  send: (req: Req) => Promise<Res>
  timeoutMs: number
  attempts: number
  baseDelayMs: number
  sleep: (ms: number) => Promise<void>
}) {
  async function call(req: Req): Promise<Result<any, ClientError>> {
    return ok(await options.send(req))
  }
  return { call }
}
