import { expect, test } from "bun:test"
import { JobStore } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const store0 = new JobStore()
export type SizeIsNumber = Expect<Equal<typeof store0.size, number>>

test("enqueue stores and returns a queued job", () => {
  const store = new JobStore()
  expect(store.enqueue("j1", 10)).toEqual({ id: "j1", status: "queued", queuedAt: 10 })
  expect(store.get("j1")).toEqual({ id: "j1", status: "queued", queuedAt: 10 })
  expect(store.size).toBe(1)
})

test("enqueue rejects a duplicate id", () => {
  const store = new JobStore()
  store.enqueue("j1", 10)
  expect(() => store.enqueue("j1", 11)).toThrow("job j1 already exists")
  expect(store.size).toBe(1)
})

test("get returns undefined for an unknown id", () => {
  expect(new JobStore().get("nope")).toBe(undefined)
})

test("apply on an unknown job", () => {
  const store = new JobStore()
  expect(store.apply({ _tag: "JobStarted", jobId: "ghost", worker: "w", at: 1 })).toEqual({
    ok: false,
    error: "unknown job ghost",
  })
  expect(store.size).toBe(0)
})

test("apply stores the new job when ok", () => {
  const store = new JobStore()
  store.enqueue("j1", 10)
  const result = store.apply({ _tag: "JobStarted", jobId: "j1", worker: "w1", at: 20 })
  expect(result).toEqual({
    ok: true,
    job: { id: "j1", status: "running", queuedAt: 10, startedAt: 20, worker: "w1" },
  })
  expect(store.get("j1")).toEqual({ id: "j1", status: "running", queuedAt: 10, startedAt: 20, worker: "w1" })
})

test("apply leaves the job alone when the transition is invalid", () => {
  const store = new JobStore()
  store.enqueue("j1", 10)
  const result = store.apply({ _tag: "JobSucceeded", jobId: "j1", at: 20 })
  expect(result).toEqual({ ok: false, error: "cannot succeed a queued job" })
  expect(store.get("j1")).toEqual({ id: "j1", status: "queued", queuedAt: 10 })
})

test("counts has all four keys, zeros included", () => {
  expect(new JobStore().counts()).toEqual({ queued: 0, running: 0, failed: 0, succeeded: 0 })
})

test("full lifecycle: queue, start, fail, retry, start, succeed", () => {
  const store = new JobStore()
  store.enqueue("j1", 1)
  store.enqueue("j2", 2)
  expect(store.counts()).toEqual({ queued: 2, running: 0, failed: 0, succeeded: 0 })
  store.apply({ _tag: "JobStarted", jobId: "j1", worker: "w1", at: 3 })
  expect(store.counts()).toEqual({ queued: 1, running: 1, failed: 0, succeeded: 0 })
  store.apply({ _tag: "JobFailed", jobId: "j1", reason: "timeout", at: 4 })
  expect(store.counts()).toEqual({ queued: 1, running: 0, failed: 1, succeeded: 0 })
  store.apply({ _tag: "JobQueued", jobId: "j1", at: 5 })
  expect(store.counts()).toEqual({ queued: 2, running: 0, failed: 0, succeeded: 0 })
  store.apply({ _tag: "JobStarted", jobId: "j1", worker: "w2", at: 6 })
  store.apply({ _tag: "JobSucceeded", jobId: "j1", at: 7 })
  expect(store.counts()).toEqual({ queued: 1, running: 0, failed: 0, succeeded: 1 })
  expect(store.get("j1")).toEqual({
    id: "j1",
    status: "succeeded",
    queuedAt: 5,
    startedAt: 6,
    worker: "w2",
    finishedAt: 7,
  })
  expect(store.size).toBe(2)
})

test("state is truly private", () => {
  const store = new JobStore()
  store.enqueue("j1", 1)
  expect(Object.keys(store).length).toBe(0)
  expect(JSON.stringify(store)).toBe("{}")
  expect("jobs" in store).toBe(false)
})
