export const JobStatus = {
  Queued: "queued",
  Running: "running",
  Done: "done"
} as const

export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus]
