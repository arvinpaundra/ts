// Relay tracks every job through four states. The current Job type is a bag of optionals, so it
// allows nonsense: a queued job with a worker, a failed job with no reason. Every reader has to
// re-check the fields.
//
// Replace Job with a union of one interface per state, then rewrite durationMs and summary by
// narrowing on status instead of checking for undefined.
//
// Rules:
// - Export Queued, Running, Failed, Succeeded and Job (Job is the union of the four).
// - Every job has id and queuedAt. running adds startedAt and worker. failed and succeeded add
//   finishedAt as well. failed also has a reason.
// - durationMs: null for queued and running. finishedAt - startedAt for failed and succeeded.
// - summary: "job_1 queued", "job_1 running on w1", "job_1 failed after 120ms: timeout",
//   "job_1 succeeded in 120ms".

export interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "failed" | "succeeded"
  readonly queuedAt: number
  readonly startedAt?: number
  readonly worker?: string
  readonly finishedAt?: number
  readonly reason?: string
}

export function durationMs(job: Job): number | null {
  if (job.startedAt === undefined || job.finishedAt === undefined) return null
  return job.finishedAt - job.startedAt
}

export function summary(job: Job): string {
  if (job.status === "queued") return `${job.id} queued`
  if (job.status === "running") return `${job.id} running on ${job.worker}`
  if (job.status === "failed") return `${job.id} failed after ${durationMs(job)}ms: ${job.reason}`
  return `${job.id} succeeded in ${durationMs(job)}ms`
}
