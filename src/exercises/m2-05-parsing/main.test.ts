import { expect, test } from "bun:test"
import { parseWebhook } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type BodyIsUnknown = Expect<Equal<Parameters<typeof parseWebhook>[1], unknown>>

const ci = (type: string, extra: object = {}) => ({ type, build: { id: "b1", runner: "r1" }, timestamp: 10, ...extra })

test("ci queued", () => expect(parseWebhook("ci", ci("build.queued"))).toEqual({ _tag: "JobQueued", jobId: "b1", at: 10 }))
test("ci started", () =>
  expect(parseWebhook("ci", ci("build.started"))).toEqual({ _tag: "JobStarted", jobId: "b1", worker: "r1", at: 10 }))
test("ci finished, success", () =>
  expect(parseWebhook("ci", ci("build.finished", { conclusion: "success" }))).toEqual({ _tag: "JobSucceeded", jobId: "b1", at: 10 }))
test("ci finished, failure with message", () =>
  expect(parseWebhook("ci", ci("build.finished", { conclusion: "failure", message: "oom" }))).toEqual({
    _tag: "JobFailed",
    jobId: "b1",
    reason: "oom",
    at: 10,
  }))
test("ci finished, failure without message", () =>
  expect(parseWebhook("ci", ci("build.finished", { conclusion: "failure" }))).toEqual({
    _tag: "JobFailed",
    jobId: "b1",
    reason: "failed",
    at: 10,
  }))
test("ci started needs a runner", () =>
  expect(() => parseWebhook("ci", { type: "build.started", build: { id: "b1" }, timestamp: 1 })).toThrow(
    "ci: build.runner must be a string",
  ))
test("ci body must be an object", () => expect(() => parseWebhook("ci", null)).toThrow("ci: expected an object"))
test("ci array is not an object", () => expect(() => parseWebhook("ci", [])).toThrow("ci: expected an object"))
test("ci build.id must be a string", () =>
  expect(() => parseWebhook("ci", { type: "build.queued", build: { id: 7 }, timestamp: 1 })).toThrow(
    "ci: build.id must be a string",
  ))
test("ci timestamp must be a number", () =>
  expect(() => parseWebhook("ci", { type: "build.queued", build: { id: "b" }, timestamp: "1" })).toThrow(
    "ci: timestamp must be a number",
  ))
test("ci unknown type", () => expect(() => parseWebhook("ci", ci("build.exploded"))).toThrow("ci: unknown type build.exploded"))

test("cron queued", () =>
  expect(parseWebhook("cron", { job: "j1", state: "queued", at: 5 })).toEqual({ _tag: "JobQueued", jobId: "j1", at: 5 }))
test("cron running", () =>
  expect(parseWebhook("cron", { job: "j1", state: "running", host: "h1", at: 5 })).toEqual({
    _tag: "JobStarted",
    jobId: "j1",
    worker: "h1",
    at: 5,
  }))
test("cron ok", () =>
  expect(parseWebhook("cron", { job: "j1", state: "ok", at: 5 })).toEqual({ _tag: "JobSucceeded", jobId: "j1", at: 5 }))
test("cron error with text", () =>
  expect(parseWebhook("cron", { job: "j1", state: "error", error: "disk full", at: 5 })).toEqual({
    _tag: "JobFailed",
    jobId: "j1",
    reason: "disk full",
    at: 5,
  }))
test("cron error without text", () =>
  expect(parseWebhook("cron", { job: "j1", state: "error", at: 5 })).toEqual({
    _tag: "JobFailed",
    jobId: "j1",
    reason: "failed",
    at: 5,
  }))
test("cron running needs a host", () =>
  expect(() => parseWebhook("cron", { job: "j1", state: "running", at: 5 })).toThrow("cron: host must be a string"))
test("cron job must be a string", () =>
  expect(() => parseWebhook("cron", { job: 1, state: "ok", at: 5 })).toThrow("cron: job must be a string"))
test("cron unknown state", () =>
  expect(() => parseWebhook("cron", { job: "j1", state: "paused", at: 5 })).toThrow("cron: unknown state paused"))
test("cron body must be an object", () => expect(() => parseWebhook("cron", "nope")).toThrow("cron: expected an object"))

test("unknown source", () => expect(() => parseWebhook("github", {})).toThrow("unknown source: github"))
test("inherited names are not sources", () => expect(() => parseWebhook("toString", {})).toThrow("unknown source: toString"))
