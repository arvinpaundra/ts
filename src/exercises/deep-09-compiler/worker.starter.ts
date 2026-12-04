import { Job } from "./job"
import { JobStatus } from "./status"

export class Worker {
  constructor(
    private readonly name: string,
    public status: JobStatus = JobStatus.Queued
  ) {}

  start(job: Job): string {
    this.status = JobStatus.Running
    return `${this.name} ran ${job.id}`
  }
}
