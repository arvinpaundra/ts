export type JobStatus = "queued" | "running" | "done" | "failed"

export interface Job {
  id: string
  status: JobStatus
  attempts: number
  frozen?: false
}

export interface FrozenJob {
  readonly id: string
  readonly status: JobStatus
  readonly attempts: number
  readonly frozen: true
}

export function freeze(job: Job): FrozenJob {
  return Object.freeze({ id: job.id, status: job.status, attempts: job.attempts, frozen: true as const })
}

export function bumpAttempts(job: Job): void {
  job.attempts += 1
}

export type RetryOptions =
  | { maxAttempts: number; delayMs?: number }
  | { maxAttempts?: number; delayMs: number }

export function retryDelay(options: RetryOptions, attempt: number): number | undefined {
  const maxAttempts = options.maxAttempts ?? 3
  const delayMs = options.delayMs ?? 100
  if (attempt >= maxAttempts) return undefined
  return delayMs * 2 ** attempt
}

export interface Handlers {
  "job.queued": (id: string) => string
  "job.done": (id: string) => string
}

type NoExtraKeys<H> = Record<Exclude<keyof H, keyof Handlers>, never>

export function registerHandlers<H extends Handlers>(handlers: H & NoExtraKeys<H>): string[] {
  return Object.keys(handlers).sort()
}
