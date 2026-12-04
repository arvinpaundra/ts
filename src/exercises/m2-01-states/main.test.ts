import { expect, test } from "bun:test"
import { durationMs, summary } from "./main.ts"
import type { Failed, Job, Queued, Running, Succeeded } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const queued: Queued = { id: "job_1", status: "queued", queuedAt: 0 }
const running: Running = { id: "job_1", status: "running", queuedAt: 0, startedAt: 10, worker: "w1" }
const failed: Failed = {
  id: "job_1",
  status: "failed",
  queuedAt: 0,
  startedAt: 10,
  worker: "w1",
  finishedAt: 130,
  reason: "timeout"
}
const succeeded: Succeeded = { id: "job_1", status: "succeeded", queuedAt: 0, startedAt: 10, worker: "w1", finishedAt: 130 }

test("durationMs: queued is null", () => expect(durationMs(queued)).toBe(null))
test("durationMs: running is null", () => expect(durationMs(running)).toBe(null))
test("durationMs: failed", () => expect(durationMs(failed)).toBe(120))
test("durationMs: succeeded", () => expect(durationMs(succeeded)).toBe(120))
test("summary: queued", () => expect(summary(queued)).toBe("job_1 queued"))
test("summary: running", () => expect(summary(running)).toBe("job_1 running on w1"))
test("summary: failed", () => expect(summary(failed)).toBe("job_1 failed after 120ms: timeout"))
test("summary: succeeded", () => expect(summary(succeeded)).toBe("job_1 succeeded in 120ms"))

// @ts-expect-error: a queued job has no worker
export const queuedWithWorker: Job = { status: "queued", id: "j", queuedAt: 0, worker: "w1" }
// @ts-expect-error: a running job needs startedAt and worker
export const runningWithout: Job = { status: "running", id: "j", queuedAt: 0 }
// @ts-expect-error: a failed job needs a reason
export const failedWithoutReason: Job = {
  status: "failed",
  id: "j",
  queuedAt: 0,
  startedAt: 1,
  worker: "w1",
  finishedAt: 2
}

export type States = Expect<Equal<Job["status"], "queued" | "running" | "failed" | "succeeded">>
