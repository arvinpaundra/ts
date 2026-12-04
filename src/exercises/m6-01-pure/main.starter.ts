// Relay retries failed jobs. The first version of planRetry read the clock, rolled its own dice,
// bumped job.attempt in place and logged. Nobody could test it without faking Date and Math.
// Make the decision pure, and keep the side effects in a thin shell.
//
// Rules:
// - planRetry(job, now, jitter) is pure: no clock, no randomness, no logging, no mutation of `job`.
//   `now` is epoch milliseconds, `jitter` is a number in [0, 1).
// - If job.attempt is 5 or more, the decision is { _tag: "GiveUp", reason: `attempt <n> exceeds limit` }.
// - Otherwise the delay is 1000 * 2 ** job.attempt milliseconds plus Math.floor(jitter * 1000).
//   The decision is { _tag: "RetryAt", at: now + delay, job: <a COPY of job with attempt + 1> }.
// - runRetry(deps, job) is the shell. It calls deps.now() and deps.random() once each, calls planRetry,
//   then for GiveUp calls deps.log(`give up <id>: <reason>`), and for RetryAt calls
//   deps.schedule(decision.job, decision.at) and then deps.log(`retry <id> at <at>`).

export interface Job {
  readonly id: string
  readonly kind: "email" | "slack" | "http"
  readonly payload: string
  readonly attempt: number
}

export type RetryDecision =
  | { readonly _tag: "GiveUp"; readonly reason: string }
  | { readonly _tag: "RetryAt"; readonly at: number; readonly job: Job }

export interface ShellDeps {
  now(): number
  random(): number
  log(message: string): void
  schedule(job: Job, at: number): void
}

export function planRetry(_job: Job, _now: number, _jitter: number): RetryDecision {
  return { _tag: "GiveUp", reason: "todo" }
}

export function runRetry(_deps: ShellDeps, _job: Job): void {}
