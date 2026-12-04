import { expect, test } from "bun:test"
import { InvalidJson, InvalidPayload, parseBody, statusOf, UnknownSource, type ParseError } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type Tags = Expect<Equal<ParseError["_tag"], "UnknownSource" | "InvalidJson" | "InvalidPayload">>

const body = (o: object) => JSON.stringify(o)

test("JobQueued", () =>
  expect(parseBody("relay", body({ _tag: "JobQueued", jobId: "j1", at: 1 }))).toEqual({
    ok: true,
    event: { _tag: "JobQueued", jobId: "j1", at: 1 },
  }))
test("JobStarted", () =>
  expect(parseBody("relay", body({ _tag: "JobStarted", jobId: "j1", worker: "w1", at: 2 }))).toEqual({
    ok: true,
    event: { _tag: "JobStarted", jobId: "j1", worker: "w1", at: 2 },
  }))
test("JobFailed", () =>
  expect(parseBody("relay", body({ _tag: "JobFailed", jobId: "j1", reason: "oom", at: 3 }))).toEqual({
    ok: true,
    event: { _tag: "JobFailed", jobId: "j1", reason: "oom", at: 3 },
  }))
test("JobSucceeded", () =>
  expect(parseBody("relay", body({ _tag: "JobSucceeded", jobId: "j1", at: 4 }))).toEqual({
    ok: true,
    event: { _tag: "JobSucceeded", jobId: "j1", at: 4 },
  }))

test("unknown source", () => {
  const result = parseBody("github", "{}")
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("UnknownSource")
    expect(result.error instanceof UnknownSource).toBe(true)
    expect(result.error.message).toBe("unknown source: github")
  }
})

test("invalid JSON keeps the SyntaxError as cause", () => {
  const result = parseBody("relay", "{ nope")
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("InvalidJson")
    expect(result.error instanceof InvalidJson).toBe(true)
    expect(result.error.cause instanceof SyntaxError).toBe(true)
  }
})

function problemOf(text: string): string | undefined {
  const result = parseBody("relay", text)
  if (result.ok || result.error._tag !== "InvalidPayload") return undefined
  expect(result.error instanceof InvalidPayload).toBe(true)
  return result.error.problem
}

test("payload must be an object", () => expect(problemOf("[1]")).toBe("body must be an object"))
test("null is not an object", () => expect(problemOf("null")).toBe("body must be an object"))
test("_tag must be a string", () => expect(problemOf(body({ jobId: "j1", at: 1 }))).toBe("_tag must be a string"))
test("unknown _tag", () => expect(problemOf(body({ _tag: "JobPaused", jobId: "j1", at: 1 }))).toBe("unknown _tag JobPaused"))
test("jobId must be a string", () => expect(problemOf(body({ _tag: "JobQueued", jobId: 1, at: 1 }))).toBe("jobId must be a string"))
test("at must be a number", () => expect(problemOf(body({ _tag: "JobQueued", jobId: "j1", at: "1" }))).toBe("at must be a number"))
test("JobStarted needs a worker", () =>
  expect(problemOf(body({ _tag: "JobStarted", jobId: "j1", at: 1 }))).toBe("worker must be a string"))
test("JobFailed needs a reason", () =>
  expect(problemOf(body({ _tag: "JobFailed", jobId: "j1", at: 1 }))).toBe("reason must be a string"))

test("statuses", () => {
  expect(statusOf(new UnknownSource("x"))).toBe(404)
  expect(statusOf(new InvalidJson("x", new SyntaxError("bad")))).toBe(400)
  expect(statusOf(new InvalidPayload("x", "oops"))).toBe(422)
})

test("never throws", () => {
  const inputs = ["", "{", "null", "[]", "42", '"text"', "{}", body({ _tag: 1 }), body({ _tag: "JobQueued" })]
  const run = () => inputs.map((text) => parseBody("relay", text).ok)
  expect(run()).toEqual([false, false, false, false, false, false, false, false, false])
  expect(parseBody("nope", "{").ok).toBe(false)
})
