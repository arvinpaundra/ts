import { expect, test } from "bun:test"
import {
  forward,
  makeBus,
  markQueued,
  memoryRepo,
  type Events,
  type Job,
  type JobEvent,
  type JobFailed,
  type JobStarted,
  type Publisher,
  type QueuedJob,
  type Reader,
  type Repo,
  type Writer,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const job: Job = { id: "j1", kind: "email", payload: "{}", attempt: 0 }
const failed: JobFailed = { _tag: "JobFailed", jobId: "j1", reason: "oom" }
const started: JobStarted = { _tag: "JobStarted", jobId: "j1" }

export type MarkQueuedArgs = Expect<Equal<Parameters<typeof markQueued>[0], Reader<Job>>>
export type MarkQueuedWriter = Expect<Equal<Parameters<typeof markQueued>[1], Writer<QueuedJob>>>

export function typeChecks(
  readQueued: Reader<QueuedJob>,
  readJob: Reader<Job>,
  writeQueued: Writer<QueuedJob>,
  writeJob: Writer<Job>,
  repoQueued: Repo<QueuedJob>,
  repoJob: Repo<Job>,
  publishEvent: Publisher<JobEvent>,
  publishStarted: Publisher<JobStarted>,
  eventsStarted: Events<JobStarted>,
  eventsAll: Events<JobEvent>,
) {
  const r1: Reader<Job> = readQueued
  // @ts-expect-error: a Reader<Job> may return a Job that was never queued
  const r2: Reader<QueuedJob> = readJob
  const w1: Writer<QueuedJob> = writeJob
  // @ts-expect-error: a Writer<QueuedJob> cannot accept every Job
  const w2: Writer<Job> = writeQueued
  // @ts-expect-error: Repo<QueuedJob> reads and writes QueuedJob, so it is not a Repo<Job>
  const p1: Repo<Job> = repoQueued
  const p2: Reader<Job> = repoQueued
  const p3: Writer<QueuedJob> = repoJob
  const b1: Publisher<JobStarted> = publishEvent
  // @ts-expect-error: a Publisher<JobStarted> cannot accept a JobFailed
  const b2: Publisher<JobEvent> = publishStarted
  const b3: Events<JobEvent> = eventsStarted
  // @ts-expect-error: an Events<JobEvent> may deliver a JobFailed
  const b4: Events<JobStarted> = eventsAll
  forward(eventsStarted, publishEvent)
  return [r1, r2, w1, w2, p1, p2, p3, b1, b2, b3, b4]
}

test("markQueued copies a known job and stamps queuedAt", () => {
  const jobs = memoryRepo<Job>()
  const queued = memoryRepo<QueuedJob>()
  jobs.put(job)
  expect(markQueued(jobs, queued, "j1", 500)).toBe(true)
  expect(queued.get("j1")).toEqual({ ...job, queuedAt: 500 })
})
test("markQueued returns false and writes nothing for an unknown id", () => {
  const jobs = memoryRepo<Job>()
  const queued = memoryRepo<QueuedJob>()
  expect(markQueued(jobs, queued, "nope", 1)).toBe(false)
  expect(queued.get("nope")).toBe(undefined)
})
test("a queued-job repo can be the reader of plain jobs", () => {
  const queued = memoryRepo<QueuedJob>()
  const again = memoryRepo<QueuedJob>()
  queued.put({ ...job, queuedAt: 1 })
  expect(markQueued(queued, again, "j1", 9)).toBe(true)
  expect(again.get("j1")?.queuedAt).toBe(9)
})
test("a bus calls handlers in subscription order", () => {
  const bus = makeBus<JobEvent>()
  const seen: string[] = []
  bus.subscribe((e) => seen.push(`a:${e._tag}`))
  bus.subscribe((e) => seen.push(`b:${e._tag}`))
  bus.publish(started)
  bus.publish(failed)
  expect(seen).toEqual(["a:JobStarted", "b:JobStarted", "a:JobFailed", "b:JobFailed"])
})
test("forward sends every event to the other bus", () => {
  const from = makeBus<JobStarted>()
  const to = makeBus<JobEvent>()
  const seen: string[] = []
  to.subscribe((e) => seen.push(e.jobId))
  forward(from, to)
  from.publish(started)
  from.publish({ _tag: "JobStarted", jobId: "j2" })
  expect(seen).toEqual(["j1", "j2"])
})
