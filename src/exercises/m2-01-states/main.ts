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

export function durationMs(job: Job): number | null {
  switch (job.status) {
    case "queued":
    case "running":
      return null
    case "failed":
    case "succeeded":
      return job.finishedAt - job.startedAt
  }
}

export function summary(job: Job): string {
  switch (job.status) {
    case "queued":
      return `${job.id} queued`
    case "running":
      return `${job.id} running on ${job.worker}`
    case "failed":
      return `${job.id} failed after ${job.finishedAt - job.startedAt}ms: ${job.reason}`
    case "succeeded":
      return `${job.id} succeeded in ${job.finishedAt - job.startedAt}ms`
  }
}
