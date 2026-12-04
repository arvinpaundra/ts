import { expect, test } from "bun:test"
import { JobStore, receive, type ReceiveError } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type Tags = Expect<
  Equal<ReceiveError["_tag"], "UnknownSource" | "InvalidJson" | "InvalidPayload" | "UnknownJob" | "InvalidTransition">
>

const send = (store: JobStore, event: object) => receive(store, "relay", JSON.stringify(event))
const queued = (jobId: string, at: number) => ({ _tag: "JobQueued", jobId, at })
const started = (jobId: string, at: number) => ({ _tag: "JobStarted", jobId, worker: "w1", at })

test("queueing a new job creates it", () => {
  const reply = send(new JobStore(), queued("j1", 10))
  expect(reply.status).toBe(201)
  expect(JSON.parse(reply.body)).toEqual({ id: "j1", status: "queued", queuedAt: 10 })
})

test("the job is stored", () => {
  const store = new JobStore()
  send(store, queued("j1", 10))
  expect(store.get("j1")).toEqual({ id: "j1", status: "queued", queuedAt: 10 })
})

test("starting a queued job", () => {
  const store = new JobStore()
  send(store, queued("j1", 10))
  const reply = send(store, started("j1", 20))
  expect(reply.status).toBe(200)
  expect(JSON.parse(reply.body)).toEqual({ id: "j1", status: "running", queuedAt: 10, startedAt: 20, worker: "w1" })
})

test("a full lifecycle with a retry", () => {
  const store = new JobStore()
  expect(send(store, queued("j1", 1)).status).toBe(201)
  expect(send(store, started("j1", 2)).status).toBe(200)
  const failed = send(store, { _tag: "JobFailed", jobId: "j1", reason: "oom", at: 3 })
  expect(failed.status).toBe(200)
  expect(JSON.parse(failed.body)).toEqual({
    id: "j1",
    status: "failed",
    queuedAt: 1,
    startedAt: 2,
    worker: "w1",
    finishedAt: 3,
    reason: "oom",
  })
  const retried = send(store, queued("j1", 4))
  expect(retried.status).toBe(200)
  expect(JSON.parse(retried.body)).toEqual({ id: "j1", status: "queued", queuedAt: 4 })
  expect(send(store, started("j1", 5)).status).toBe(200)
  const done = send(store, { _tag: "JobSucceeded", jobId: "j1", at: 6 })
  expect(done.status).toBe(200)
  expect(JSON.parse(done.body)).toEqual({
    id: "j1",
    status: "succeeded",
    queuedAt: 4,
    startedAt: 5,
    worker: "w1",
    finishedAt: 6,
  })
})

test("an event for an unknown job is a 404", () => {
  const reply = send(new JobStore(), started("nope", 1))
  expect(reply.status).toBe(404)
  expect(JSON.parse(reply.body)).toEqual({ error: "UnknownJob", message: "unknown job: nope" })
})

test("an invalid transition is a 409 and leaves the job alone", () => {
  const store = new JobStore()
  send(store, queued("j1", 1))
  send(store, started("j1", 2))
  send(store, { _tag: "JobSucceeded", jobId: "j1", at: 3 })
  const reply = send(store, started("j1", 4))
  expect(reply.status).toBe(409)
  expect(JSON.parse(reply.body)).toEqual({ error: "InvalidTransition", message: "cannot start a succeeded job" })
  expect(store.get("j1")?.status).toBe("succeeded")
})

test("queueing a job that is already queued is a 409", () => {
  const store = new JobStore()
  send(store, queued("j1", 1))
  const reply = send(store, queued("j1", 2))
  expect(reply.status).toBe(409)
  expect(JSON.parse(reply.body)).toEqual({ error: "InvalidTransition", message: "cannot queue a queued job" })
})

test("an unknown source is a 404", () => {
  const reply = receive(new JobStore(), "github", "{}")
  expect(reply.status).toBe(404)
  expect(JSON.parse(reply.body)).toEqual({ error: "UnknownSource", message: "unknown source: github" })
})

test("bad JSON is a 400", () => {
  const reply = receive(new JobStore(), "relay", "{ nope")
  expect(reply.status).toBe(400)
  expect(JSON.parse(reply.body)).toEqual({ error: "InvalidJson", message: "relay: body is not valid JSON" })
})

test("a bad payload is a 422", () => {
  const reply = send(new JobStore(), { _tag: "JobStarted", jobId: "j1", at: 1 })
  expect(reply.status).toBe(422)
  expect(JSON.parse(reply.body)).toEqual({ error: "InvalidPayload", message: "relay: worker must be a string" })
})
