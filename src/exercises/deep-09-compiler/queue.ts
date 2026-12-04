import type { Job } from "./job.ts"

const waiting: Job[] = []

export function push(job: Job): number {
  return waiting.push(job)
}

export function shift(): Job | undefined {
  return waiting.shift()
}
