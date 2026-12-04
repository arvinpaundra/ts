import type { Job } from "./job.ts"
import * as Queue from "./queue.ts"
import { JobStatus } from "./status.ts"
import { Worker } from "./worker.ts"

const jobs: Job[] = [
  { id: "job_1", kind: "email.send" },
  { id: "job_2", kind: "webhook.deliver" }
]

for (const job of jobs) Queue.push(job)

const worker = new Worker("w1")
const log: string[] = []
for (let next = Queue.shift(); next !== undefined; next = Queue.shift()) log.push(worker.start(next))
worker.status = JobStatus.Done

console.log(JSON.stringify({ log, status: worker.status }))
