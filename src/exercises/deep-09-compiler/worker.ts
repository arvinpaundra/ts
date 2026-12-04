import type { Job } from "./job.ts"
import { JobStatus } from "./status.ts"

export class Worker {
  private readonly name: string
  status: JobStatus

  constructor(name: string, status: JobStatus = JobStatus.Queued) {
    this.name = name
    this.status = status
  }

  start(job: Job): string {
    this.status = JobStatus.Running
    return `${this.name} ran ${job.id}`
  }
}
