import { expect, test } from "bun:test"
import {
  and,
  countLeaves,
  describe,
  evaluate,
  foldRule,
  headerEquals,
  not,
  or,
  sourceIs,
  statsBySource,
  type JobEvent,
  type RawWebhook,
  type Rule,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export function typeChecks() {
  const depth = foldRule<number>({
    and: (ns) => 1 + Math.max(0, ...ns),
    or: (ns) => 1 + Math.max(0, ...ns),
    not: (n) => 1 + n,
    sourceIs: () => 1,
    headerEquals: () => 1,
  })
  type Depth = Expect<Equal<typeof depth, (rule: Rule) => number>>
  // @ts-expect-error: every case needs a handler
  foldRule<number>({ and: () => 0, or: () => 0, not: () => 0, sourceIs: () => 0 })
  const proof: [Depth] = [true]
  return proof
}

const push: RawWebhook = { source: "github", headers: { "x-event": "push" }, body: "" }
const ping: RawWebhook = { source: "github", headers: { "x-event": "ping" }, body: "" }
const rule = and(sourceIs("github"), not(headerEquals("X-Event", "ping")))

test("foldRule folds children first and passes leaf fields", () => {
  const trace = foldRule<string>({
    and: (xs) => `and[${xs.join(",")}]`,
    or: (xs) => `or[${xs.join(",")}]`,
    not: (x) => `not(${x})`,
    sourceIs: (s) => `s:${s}`,
    headerEquals: (n, v) => `h:${n}=${v}`,
  })
  expect(trace(or(sourceIs("a"), not(headerEquals("x", "1"))))).toBe("or[s:a,not(h:x=1)]")
  expect(trace(and())).toBe("and[]")
})

test("evaluate is a fold", () => {
  expect(evaluate(push)(rule)).toBe(true)
  expect(evaluate(ping)(rule)).toBe(false)
  expect(evaluate(push)(and())).toBe(true)
  expect(evaluate(push)(or())).toBe(false)
  expect(evaluate(push)(headerEquals("x-missing", "1"))).toBe(false)
})

test("describe is a fold", () => {
  expect(describe(rule)).toBe("(source = github and not header X-Event = ping)")
  expect(describe(or(sourceIs("a"), and()))).toBe("(source = a or true)")
  expect(describe(or())).toBe("false")
})

test("countLeaves counts SourceIs and HeaderEquals", () => {
  expect(countLeaves(sourceIs("a"))).toBe(1)
  expect(countLeaves(rule)).toBe(2)
  expect(countLeaves(or(rule, not(sourceIs("b")), and()))).toBe(3)
  expect(countLeaves(and())).toBe(0)
})

test("statsBySource folds events per source", () => {
  const events: JobEvent[] = [
    { _tag: "Queued", source: "github" },
    { _tag: "Queued", source: "github" },
    { _tag: "Queued", source: "stripe" },
    { _tag: "Started", source: "github" },
    { _tag: "Succeeded", source: "github" },
    { _tag: "Started", source: "stripe" },
    { _tag: "Failed", source: "stripe", reason: "503" },
    { _tag: "Started", source: "github" },
  ]
  expect(statsBySource(events)).toEqual({
    github: { queued: 0, running: 1, succeeded: 1, failed: 0 },
    stripe: { queued: 0, running: 0, succeeded: 0, failed: 1 },
  })
  expect(statsBySource([])).toEqual({})
})

test("statsBySource does not mutate its input", () => {
  const events: readonly JobEvent[] = Object.freeze([Object.freeze({ _tag: "Queued", source: "a" } as const)])
  expect(statsBySource(events)).toEqual({ a: { queued: 1, running: 0, succeeded: 0, failed: 0 } })
  expect(events.length).toBe(1)
})
