// Relay calls flaky services. Every call needs a timeout, a retry, and a way to run a batch and
// keep going when some of it fails. The starter types everything as Promise<any>, so the result type
// is lost, and its retry makes one attempt too few and never waits. Make the types flow from the task.
//
// Rules:
// - TimeoutError extends Error, has `_tag = "TimeoutError"` and a readonly `ms`. Its message is
//   `timed out after <ms>ms`.
// - withTimeout(task, ms) resolves with the task's value, or rejects with TimeoutError if the task
//   takes longer than ms. It clears its timer when it finishes. A rejection of the task passes through.
// - retry(task, options) calls task up to `attempts` times in total (attempts: 3 means 1 call + 2 retries).
// - After a failed call that is not the last, it waits with `sleep(delayMs(n))`, where n is 1 for the
//   first retry, 2 for the second, and so on. It never sleeps after the last attempt.
// - If every attempt fails it rejects with the LAST error.
// - If `shouldRetry` is given and returns false for an error, retry rejects with that error at once,
//   without sleeping.
// - settle(tasks) starts every task and returns { ok, failed }: the values of the tasks that
//   resolved, and the reasons of those that rejected, each in input order.

export class TimeoutError extends Error {
  readonly _tag = "TimeoutError"
  readonly ms: number
  constructor(ms: number) {
    super(`timed out after ${ms}ms`)
    this.name = "TimeoutError"
    this.ms = ms
  }
}

export function withTimeout(task: Promise<any>, ms: number): Promise<any> {
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new TimeoutError(ms)), ms)
  })
  return Promise.race([task, timeout])
}

export interface RetryOptions {
  readonly attempts: number
  readonly delayMs: (attempt: number) => number
  readonly sleep: (ms: number) => Promise<void>
  readonly shouldRetry?: (error: unknown) => boolean
}

export async function retry(task: () => Promise<any>, options: RetryOptions): Promise<any> {
  for (let attempt = 1; attempt < options.attempts; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (options.shouldRetry?.(error) === false) throw error
      if (attempt === options.attempts - 1) throw error
    }
  }
}

export async function settle(tasks: readonly (() => Promise<any>)[]): Promise<{ ok: any[]; failed: any[] }> {
  const ok: any[] = []
  const failed: any[] = []
  for (const task of tasks) {
    try {
      ok.push(await task())
    } catch (error) {
      failed.push(error)
    }
  }
  return { ok, failed }
}
