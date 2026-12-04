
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
  const events = createEmitter<ClientEvents>()

  async function call(req: Req): Promise<Result<Res, ClientError>> {
    let lastError: unknown
    for (let attempt = 1; attempt <= options.attempts; attempt++) {
      events.emit("attempt", { attempt })
      try {
        return ok(await withTimeout(options.send(req), options.timeoutMs))
      } catch (error) {
        lastError = error
        if (attempt < options.attempts) {
          const delayMs = options.baseDelayMs * 2 ** (attempt - 1)
          events.emit("retry", {
            attempt,
            delayMs,
            error: error instanceof Error ? error.message : String(error),
          })
          await options.sleep(delayMs)
        }
      }
    }
    events.emit("gaveUp", { attempts: options.attempts })
    return err(new ExhaustedError(options.attempts, lastError))
  }

  return { call, on: events.on }
}
