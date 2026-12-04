
export class TimeoutError extends Error {
  readonly _tag = "TimeoutError"
  readonly ms: number
  constructor(ms: number) {
    super(`timed out after ${ms}ms`)
    this.name = "TimeoutError"
    this.ms = ms
  }
}

export function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms)
  })
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer))
}

export interface RetryOptions {
  readonly attempts: number
  readonly delayMs: (attempt: number) => number
  readonly sleep: (ms: number) => Promise<void>
  readonly shouldRetry?: (error: unknown) => boolean
}

export async function retry<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  let attempt = 1
  for (;;) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= options.attempts || options.shouldRetry?.(error) === false) throw error
      await options.sleep(options.delayMs(attempt))
      attempt++
    }
  }
}

export async function settle<T>(
  tasks: readonly (() => Promise<T>)[],
): Promise<{ ok: T[]; failed: unknown[] }> {
  const results = await Promise.allSettled(tasks.map((task) => task()))
  const ok: T[] = []
  const failed: unknown[] = []
  for (const r of results) {
    if (r.status === "fulfilled") ok.push(r.value)
    else failed.push(r.reason)
  }
  return { ok, failed }
}
