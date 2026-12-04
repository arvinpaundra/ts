export interface RetryOptions {
  readonly maxAttempts: number
  readonly baseMs: number
  readonly sleep: (ms: number) => Promise<void>
}
export type Retry = <T>(op: (attempt: number) => Promise<T>, options: RetryOptions) => Promise<T>

export const retry: Retry = async (op, { maxAttempts, baseMs, sleep }) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await op(attempt)
    } catch (error) {
      if (attempt >= maxAttempts) throw error
      await sleep(baseMs * 2 ** (attempt - 1))
    }
  }
}
