// Relay tracks every job through a small state machine:
//   queued -> running -> failed | succeeded, and failed -> queued (retry).
// Anything else is an invalid transition. tsc reports errors. Fix them, then make the tests pass.
//
// Rules:
// - start, fail, succeed and retry each accept only the one state they apply to, and return the
//   state they produce: start(Queued, worker, at): Running, fail(Running, reason, at): Failed,
//   succeed(Running, at): Succeeded, retry(Failed, at): Queued.
// - Build each new job by listing its fields. retry gives queuedAt = at and drops worker, startedAt,
//   finishedAt and reason.
// - transition(job, event) handles events that arrive at runtime, where the state isn't known:
//   - event.jobId differs from job.id: { ok: false, error: "event for <event.jobId> applied to <job.id>" }
//   - JobStarted on queued, JobFailed or JobSucceeded on running, JobQueued on failed: { ok: true, job }
//   - anything else: { ok: false, error: "cannot <verb> a <status> job" }, with verb one of
//     queue | start | fail | succeed and status the job's current status,
//     e.g. "cannot start a succeeded job".

interface JobBase {
  readonly id: string
  readonly queuedAt: number
}
export interface Queued extends JobBase {
  readonly status: "queued"
}
export interface Running extends JobBase {
  readonly status: "running"
  readonly startedAt: number
  readonly worker: string
}
export interface Failed extends JobBase {
  readonly status: "failed"
  readonly startedAt: number
  readonly worker: string
  readonly finishedAt: number
  readonly reason: string
}
export interface Succeeded extends JobBase {
  readonly status: "succeeded"
  readonly startedAt: number
  readonly worker: string
  readonly finishedAt: number
}
export type Job = Queued | Running | Failed | Succeeded

export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly at: number }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string; readonly at: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string; readonly at: number }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly at: number }

export type Transition =
  | { readonly ok: true; readonly job: Job }
  | { readonly ok: false; readonly error: string }

export function start(job: Job, worker: string, at: number): Job {
  return { id: job.id, queuedAt: job.queuedAt, status: "running", startedAt: at, worker }
}

export function fail(job: Job, reason: string, at: number): Job {
  return {
    id: job.id,
    queuedAt: job.queuedAt,
    status: "failed",
    startedAt: job.startedAt,
    worker: job.worker,
    finishedAt: at,
    reason,
  }
}

export function succeed(job: Job, at: number): Job {
  return {
    id: job.id,
    queuedAt: job.queuedAt,
    status: "succeeded",
    startedAt: job.startedAt,
    worker: job.worker,
    finishedAt: at,
  }
}

export function retry(job: Job, at: number): Job {
  return { id: job.id, queuedAt: at, status: "queued" }
}

export function transition(job: Job, event: JobEvent): Transition {
  if (event._tag === "JobStarted") return { ok: true, job: start(job, event.worker, event.at) }
  return { ok: true, job }
}
