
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

export function planRetry(job: Job, now: number, jitter: number): RetryDecision {
  if (job.attempt >= 5) return { _tag: "GiveUp", reason: `attempt ${job.attempt} exceeds limit` }
  const delay = 1000 * 2 ** job.attempt + Math.floor(jitter * 1000)
  return { _tag: "RetryAt", at: now + delay, job: { ...job, attempt: job.attempt + 1 } }
}

export function runRetry(deps: ShellDeps, job: Job): void {
  const decision = planRetry(job, deps.now(), deps.random())
  switch (decision._tag) {
    case "GiveUp":
      deps.log(`give up ${job.id}: ${decision.reason}`)
      return
    case "RetryAt":
      deps.schedule(decision.job, decision.at)
      deps.log(`retry ${job.id} at ${decision.at}`)
      return
  }
}
