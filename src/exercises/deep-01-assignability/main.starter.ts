// Relay passes jobs, retry options and handler tables between modules. Three misuses
// type-check today and should not. Change the TYPES (and finish retryDelay) so the tests pass.
//
// Rules:
// - A FrozenJob must NOT be accepted by bumpAttempts(job: Job), and a plain Job must not be
//   accepted where a FrozenJob is required. `Readonly<Job>` alone does not stop the first one:
//   make the two types incompatible (a `frozen` flag typed `true` on one side and
//   `false | undefined` on the other works). freeze() must set frozen: true on the copy.
// - RetryOptions is a weak type: `{}` is accepted. Require at least one of maxAttempts and
//   delayMs; a typo like { retries: 3 } must stay an error.
// - retryDelay(options, attempt) returns delayMs * 2 ** attempt (delayMs defaults to 100) and
//   undefined once attempt reaches maxAttempts (default 3).
// - registerHandlers must reject a handler table with an extra key even when the table is a
//   variable, not a fresh literal. It returns the registered event names, sorted.

export type JobStatus = "queued" | "running" | "done" | "failed"

export interface Job {
  id: string
  status: JobStatus
  attempts: number
}

export type FrozenJob = Readonly<Job>

export function freeze(job: Job): FrozenJob {
  return Object.freeze({ ...job })
}

export function bumpAttempts(job: Job): void {
  job.attempts += 1
}

export interface RetryOptions {
  maxAttempts?: number
  delayMs?: number
}

export function retryDelay(options: RetryOptions, attempt: number): number | undefined {
  return 0
}

export interface Handlers {
  "job.queued": (id: string) => string
  "job.done": (id: string) => string
}

export function registerHandlers(handlers: Handlers): string[] {
  return Object.keys(handlers).sort()
}
