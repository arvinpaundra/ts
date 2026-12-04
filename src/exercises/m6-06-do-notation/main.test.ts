import { expect, test } from "bun:test"
import { err, gen, handle, handleWithFlatMap, ok, unwrap } from "./main.ts"
import type { Config, HandleError, Job, RawWebhook, Result, Routed } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const config: Config = { routes: { github: "ci" }, maxBytes: 10, jobId: "job-1" }
const hook = (source: string, body: string): RawWebhook => ({ source, headers: {}, body })

test("gen returns ok with the block's value", () => {
  expect(gen(function* () {
    const a = yield* unwrap(ok(2))
    const b = yield* unwrap(ok(3))
    return a + b
  })).toEqual(ok(5))
})

test("gen stops at the first failure and skips the rest", () => {
  let reached = false
  const r = gen(function* () {
    yield* unwrap(err("boom"))
    reached = true
    return 1
  })
  expect(r).toEqual(err("boom"))
  expect(reached).toBe(false)
})

test("gen runs finally blocks of an abandoned block", () => {
  let cleaned = false
  gen(function* () {
    try {
      yield* unwrap(err("x"))
    } finally {
      cleaned = true
    }
    return 1
  })
  expect(cleaned).toBe(true)
})

test("handle builds the routed job", () => {
  const job: Job = { id: "job-1", kind: "email", payload: "hi", attempt: 0 }
  expect(handle(hook("github", "email:hi"), config)).toEqual(ok({ queue: "ci", job } satisfies Routed))
})

test("handle reports the first failing step", () => {
  expect(handle(hook("github", "nocolon"), config)).toEqual(err({ _tag: "ParseError", reason: "expected kind:payload" }))
  expect(handle(hook("github", "sms:hi"), config)).toEqual(err({ _tag: "ParseError", reason: "unknown kind sms" }))
  expect(handle(hook("gitlab", "email:hi"), config)).toEqual(err({ _tag: "RouteNotFound", source: "gitlab" }))
  expect(handle(hook("github", "email:far too long"), config)).toEqual(err({ _tag: "TooLarge", size: 12, max: 10 }))
  expect(handle(hook("github", "email:hi"), { ...config, jobId: "" })).toEqual(err({ _tag: "InvalidJob", reason: "empty id" }))
})

test("the first error wins when several steps would fail", () => {
  expect(handle(hook("gitlab", "bad"), config)).toEqual(err({ _tag: "ParseError", reason: "expected kind:payload" }))
})

test("handle agrees with the flatMap chain", () => {
  for (const [s, b] of [["github", "http:ok"], ["x", "http:ok"], ["github", "?"], ["github", "slack:0123456789ab"]] as const) {
    expect(handle(hook(s, b), config)).toEqual(handleWithFlatMap(hook(s, b), config))
  }
})

export function typeChecks() {
  const r1 = null as unknown as Result<number, "A">
  const r2 = null as unknown as Result<string, "B">
  const block = gen(function* () {
    const a = yield* unwrap(r1)
    const b = yield* unwrap(r2)
    return { a, b }
  })
  type Union = Expect<Equal<typeof block, Result<{ a: number; b: string }, "A" | "B">>>
  const single = gen(function* () {
    return yield* unwrap(r1)
  })
  type One = Expect<Equal<typeof single, Result<number, "A">>>
  const h = handle(hook("a", "b"), config)
  type Handled = Expect<Equal<typeof h, Result<{ queue: string; job: Job }, HandleError>>>
}
