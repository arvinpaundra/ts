// Relay's worker package runs fine under Bun, but it is not ready for Node's type stripping or for `module: nodenext`.
// Make it ready. Copy these files next to package.json and run `bun test`.
//
// Rules:
// - tsconfig.relay.json sets `module` to "nodenext" and turns on `erasableSyntaxOnly`.
// - No enum, no namespace with values, no parameter properties: every file passes `tsc --erasableSyntaxOnly`.
// - Relative imports name the real file, including the `.ts` extension, and type-only imports say `type`.
// - JobStatus stays usable as both a value and a type, and its values are the strings "queued", "running" and "done".
// - `bun main.ts` prints the same log as before, with the status as a string.
import { Job } from "./job"
import { JobStatus } from "./status"
import { Queue } from "./queue"
import { Worker } from "./worker"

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
