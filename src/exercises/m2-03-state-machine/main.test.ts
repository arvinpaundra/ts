import { expect, test } from "bun:test"
import {
  fail,
  retry,
  start,
  succeed,
  transition,
  type Failed,
  type Job,
  type JobEvent,
  type Queued,
  type Running,
  type Succeeded,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const queuedJob: Queued = { id: "j1", status: "queued", queuedAt: 10 }
const runningJob: Running = { id: "j1", status: "running", queuedAt: 10, startedAt: 20, worker: "w1" }
const failedJob: Failed = {
  id: "j1",
  status: "failed",
  queuedAt: 10,
  startedAt: 20,
  worker: "w1",
  finishedAt: 30,
  reason: "timeout",
}
const succeededJob: Succeeded = {
  id: "j1",
  status: "succeeded",
  queuedAt: 10,
  startedAt: 20,
  worker: "w1",
  finishedAt: 30,
}

export type StartReturns = Expect<Equal<ReturnType<typeof start>, Running>>
export type FailReturns = Expect<Equal<ReturnType<typeof fail>, Failed>>
export type SucceedReturns = Expect<Equal<ReturnType<typeof succeed>, Succeeded>>
export type RetryReturns = Expect<Equal<ReturnType<typeof retry>, Queued>>

// @ts-expect-error: a succeeded job cannot be started
start(succeededJob, "w1", 1)
// @ts-expect-error: a queued job cannot fail
fail(queuedJob, "boom", 1)
// @ts-expect-error: a failed job cannot succeed
succeed(failedJob, 1)
// @ts-expect-error: a running job cannot be retried
retry(runningJob, 1)

const apply = (job: Job, event: JobEvent) => transition(job, event)

test("start copies id and queuedAt, adds worker and startedAt", () => {
  expect(start(queuedJob, "w2", 25)).toEqual({
    id: "j1",
    status: "running",
    queuedAt: 10,
    startedAt: 25,
    worker: "w2",
  })
})

test("fail keeps startedAt and worker, adds finishedAt and reason", () => {
  expect(fail(runningJob, "boom", 40)).toEqual({
    id: "j1",
    status: "failed",
    queuedAt: 10,
    startedAt: 20,
    worker: "w1",
    finishedAt: 40,
    reason: "boom",
  })
})

test("succeed keeps startedAt and worker, adds finishedAt", () => {
  expect(succeed(runningJob, 40)).toEqual({
    id: "j1",
    status: "succeeded",
    queuedAt: 10,
    startedAt: 20,
    worker: "w1",
    finishedAt: 40,
  })
})

test("retry resets queuedAt and drops the old run's fields", () => {
  const job = retry(failedJob, 50)
  expect(job).toEqual({ id: "j1", status: "queued", queuedAt: 50 })
  expect("reason" in job).toBe(false)
  expect("worker" in job).toBe(false)
  expect("startedAt" in job).toBe(false)
  expect("finishedAt" in job).toBe(false)
})

test("transition: JobStarted on queued", () => {
  expect(apply(queuedJob, { _tag: "JobStarted", jobId: "j1", worker: "w9", at: 21 })).toEqual({
    ok: true,
    job: { id: "j1", status: "running", queuedAt: 10, startedAt: 21, worker: "w9" },
  })
})

test("transition: JobFailed on running", () => {
  expect(apply(runningJob, { _tag: "JobFailed", jobId: "j1", reason: "oom", at: 31 })).toEqual({
    ok: true,
    job: {
      id: "j1",
      status: "failed",
      queuedAt: 10,
      startedAt: 20,
      worker: "w1",
      finishedAt: 31,
      reason: "oom",
    },
  })
})

test("transition: JobSucceeded on running", () => {
  expect(apply(runningJob, { _tag: "JobSucceeded", jobId: "j1", at: 32 })).toEqual({
    ok: true,
    job: { id: "j1", status: "succeeded", queuedAt: 10, startedAt: 20, worker: "w1", finishedAt: 32 },
  })
})

test("transition: JobQueued on failed is a retry", () => {
  const result = apply(failedJob, { _tag: "JobQueued", jobId: "j1", at: 60 })
  expect(result).toEqual({ ok: true, job: { id: "j1", status: "queued", queuedAt: 60 } })
  if (result.ok) expect("reason" in result.job).toBe(false)
})

test("invalid: start a running job", () => {
  expect(apply(runningJob, { _tag: "JobStarted", jobId: "j1", worker: "w", at: 1 })).toEqual({
    ok: false,
    error: "cannot start a running job",
  })
})

test("invalid: start a succeeded job", () => {
  expect(apply(succeededJob, { _tag: "JobStarted", jobId: "j1", worker: "w", at: 1 })).toEqual({
    ok: false,
    error: "cannot start a succeeded job",
  })
})

test("invalid: fail a queued job", () => {
  expect(apply(queuedJob, { _tag: "JobFailed", jobId: "j1", reason: "x", at: 1 })).toEqual({
    ok: false,
    error: "cannot fail a queued job",
  })
})

test("invalid: fail a failed job", () => {
  expect(apply(failedJob, { _tag: "JobFailed", jobId: "j1", reason: "x", at: 1 })).toEqual({
    ok: false,
    error: "cannot fail a failed job",
  })
})

test("invalid: succeed a queued job", () => {
  expect(apply(queuedJob, { _tag: "JobSucceeded", jobId: "j1", at: 1 })).toEqual({
    ok: false,
    error: "cannot succeed a queued job",
  })
})

test("invalid: succeed a succeeded job", () => {
  expect(apply(succeededJob, { _tag: "JobSucceeded", jobId: "j1", at: 1 })).toEqual({
    ok: false,
    error: "cannot succeed a succeeded job",
  })
})

test("invalid: queue a running job", () => {
  expect(apply(runningJob, { _tag: "JobQueued", jobId: "j1", at: 1 })).toEqual({
    ok: false,
    error: "cannot queue a running job",
  })
})

test("invalid: queue a queued job", () => {
  expect(apply(queuedJob, { _tag: "JobQueued", jobId: "j1", at: 1 })).toEqual({
    ok: false,
    error: "cannot queue a queued job",
  })
})

test("invalid: queue a succeeded job", () => {
  expect(apply(succeededJob, { _tag: "JobQueued", jobId: "j1", at: 1 })).toEqual({
    ok: false,
    error: "cannot queue a succeeded job",
  })
})

test("id mismatch is checked first", () => {
  expect(apply(succeededJob, { _tag: "JobStarted", jobId: "j2", worker: "w", at: 1 })).toEqual({
    ok: false,
    error: "event for j2 applied to j1",
  })
})
