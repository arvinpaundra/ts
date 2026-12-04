import { expect, test } from "bun:test"
import {
  describeJob,
  enqueue,
  handlers,
  initial,
  nextStatus,
  routeLines,
  routes,
  type Job,
  type RoutePath,
  type Status,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type StatusUnion = Expect<Equal<Status, "queued" | "running" | "done" | "failed">>
export type Paths = Expect<Equal<RoutePath, "/health" | "/hooks/:source">>
export type HookMethod = Expect<Equal<(typeof routes)["hook"]["method"], "POST">>
export type HandlerKeys = Expect<Equal<keyof typeof handlers, Status>>
export type QueuedHandler = Expect<Equal<(typeof handlers)["queued"], (job: Job) => string>>
export type InitialStatus = Expect<Equal<(typeof initial)["status"], "queued">>
export type NextReturn = Expect<Equal<ReturnType<typeof nextStatus>, Status | undefined>>

export function typeChecks() {
  enqueue(initial)
  // @ts-expect-error: "queud" is not a Status
  enqueue({ id: "x", status: "queud", attempts: 0 })
}

test("routeLines lists method and path", () => {
  expect(routeLines()).toEqual(["GET /health", "POST /hooks/:source"])
})

test("describeJob dispatches on status", () => {
  const job: Job = { id: "j1", status: "running", attempts: 2 }
  expect(describeJob(job)).toBe("run j1 attempt 2")
  expect(describeJob({ ...job, status: "failed" })).toBe("fail j1 after 2")
})

test("enqueue resets the status", () => {
  expect(enqueue({ id: "j2", status: "failed", attempts: 3 })).toEqual({ id: "j2", status: "queued", attempts: 3 })
  expect(enqueue(initial).status).toBe("queued")
})

test("nextStatus walks queued to done", () => {
  expect(nextStatus("queued")).toBe("running")
  expect(nextStatus("running")).toBe("done")
  expect(nextStatus("done")).toBe(undefined)
  expect(nextStatus("failed")).toBe(undefined)
})
