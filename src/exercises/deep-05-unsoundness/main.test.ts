import { expect, test } from "bun:test"
import {
  dispatch,
  isJob,
  parseJob,
  Priority,
  readJson,
  start,
  toPriority,
  withDraft,
  type Draft,
  type Handler,
  type Job,
  type Task,
  type Webhook,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type WithDraftReturns = Expect<Equal<ReturnType<typeof withDraft>, (Job | Draft)[]>>
export type StartReturns = Expect<Equal<ReturnType<typeof start>, Task>>
export type ReadJsonIsUnknown = Expect<Equal<ReturnType<typeof readJson>, unknown>>
export type PriorityIsLiteralUnion = Expect<Equal<Priority, 0 | 1>>

export function typeChecks(list: Parameters<typeof withDraft>[0], task: Task, onJob: Handler<Job>, n: number) {
  // @ts-expect-error: the parameter must not allow mutation
  list.push({ draft: true, kind: "x" })
  // @ts-expect-error: tasks are immutable
  task.state = "running"
  // @ts-expect-error: a Job handler cannot handle a Webhook
  const wide: Handler<Job | Webhook> = onJob
  // @ts-expect-error: a plain number is not a Priority
  const p: Priority = n
  return [wide, p]
}

const job: Job = { id: "1", kind: "email" }
const draft: Draft = { draft: true, kind: "email" }

test("withDraft returns a new array and leaves the input alone", () => {
  const jobs: Job[] = [job]
  const next = withDraft(jobs, draft)
  expect(jobs.length).toBe(1)
  expect(next.length).toBe(2)
  expect(next[1]).toEqual(draft)
})

test("dispatch calls the handler with the event", () => {
  const seen: string[] = []
  dispatch<Job>({ handle: (e) => seen.push(e.id) }, job)
  expect(seen).toEqual(["1"])
})

test("start returns a new running task", () => {
  const queued: Task = { state: "queued", attempts: 0 }
  const running = start(queued)
  expect(running).toEqual({ state: "running", attempts: 1 })
  expect(queued.state).toBe("queued")
  expect(queued.attempts).toBe(0)
})

test("isJob checks both fields", () => {
  expect(isJob({ id: "1", kind: "email" })).toBe(true)
  expect(isJob({ id: 1, kind: "email" })).toBe(false)
  expect(isJob({ id: "1" })).toBe(false)
  expect(isJob(null)).toBe(false)
})

test("parseJob returns a job or throws", () => {
  expect(parseJob('{"id":"1","kind":"email"}')).toEqual(job)
  expect(() => parseJob('{"id":1,"kind":"email"}')).toThrow("invalid job")
  expect(() => parseJob("null")).toThrow("invalid job")
})

test("toPriority accepts only 0 and 1", () => {
  expect(toPriority(1)).toBe(Priority.High)
  expect(toPriority(0)).toBe(Priority.Low)
  expect(() => toPriority(7)).toThrow("invalid priority")
  expect(() => toPriority(-1)).toThrow("invalid priority")
})
