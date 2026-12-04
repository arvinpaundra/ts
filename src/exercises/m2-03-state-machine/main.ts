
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

export function start(job: Queued, worker: string, at: number): Running {
  return { id: job.id, queuedAt: job.queuedAt, status: "running", startedAt: at, worker }
}

export function fail(job: Running, reason: string, at: number): Failed {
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

export function succeed(job: Running, at: number): Succeeded {
  return {
    id: job.id,
    queuedAt: job.queuedAt,
    status: "succeeded",
    startedAt: job.startedAt,
    worker: job.worker,
    finishedAt: at,
  }
}

export function retry(job: Failed, at: number): Queued {
  return { id: job.id, queuedAt: at, status: "queued" }
}

function absurd(value: never): never {
  throw new Error(`unreachable: ${JSON.stringify(value)}`)
}

export function transition(job: Job, event: JobEvent): Transition {
  if (event.jobId !== job.id) {
    return { ok: false, error: `event for ${event.jobId} applied to ${job.id}` }
  }
  switch (event._tag) {
    case "JobQueued":
      switch (job.status) {
        case "failed":
          return { ok: true, job: retry(job, event.at) }
        case "queued":
        case "running":
        case "succeeded":
          return { ok: false, error: `cannot queue a ${job.status} job` }
      }
      break
    case "JobStarted":
      switch (job.status) {
        case "queued":
          return { ok: true, job: start(job, event.worker, event.at) }
        case "running":
        case "failed":
        case "succeeded":
          return { ok: false, error: `cannot start a ${job.status} job` }
      }
      break
    case "JobFailed":
      switch (job.status) {
        case "running":
          return { ok: true, job: fail(job, event.reason, event.at) }
        case "queued":
        case "failed":
        case "succeeded":
          return { ok: false, error: `cannot fail a ${job.status} job` }
      }
      break
    case "JobSucceeded":
      switch (job.status) {
        case "running":
          return { ok: true, job: succeed(job, event.at) }
        case "queued":
        case "failed":
        case "succeeded":
          return { ok: false, error: `cannot succeed a ${job.status} job` }
      }
      break
    default:
      return absurd(event)
  }
}
