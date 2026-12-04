import { expect, test } from "bun:test"
import {
  and,
  describe,
  evaluate,
  fromFlags,
  headerEquals,
  not,
  or,
  sourceIs,
  type JobState,
  type RawWebhook,
  type Rule,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type RuleTags = Expect<Equal<Rule["_tag"], "And" | "Or" | "Not" | "SourceIs" | "HeaderEquals">>
export type StateTags = Expect<Equal<JobState["_tag"], "Pending" | "Running" | "Failed">>

export function misuse() {
  // @ts-expect-error: Xor is not a rule
  describe({ _tag: "Xor", rules: [] })
  // @ts-expect-error: a Not wraps exactly one rule, not a list
  evaluate({ _tag: "Not", rules: [] }, { source: "a", headers: {}, body: "" })
}

const push: RawWebhook = { source: "github", headers: { "x-event": "push" }, body: "" }
const ping: RawWebhook = { source: "github", headers: { "x-event": "ping" }, body: "" }
const stripe: RawWebhook = { source: "stripe", headers: {}, body: "" }

test("evaluate handles the leaves", () => {
  expect(evaluate(sourceIs("github"), push)).toBe(true)
  expect(evaluate(sourceIs("github"), stripe)).toBe(false)
  expect(evaluate(headerEquals("X-Event", "push"), push)).toBe(true)
  expect(evaluate(headerEquals("x-event", "push"), ping)).toBe(false)
  expect(evaluate(headerEquals("x-event", "push"), stripe)).toBe(false)
})

test("evaluate combines rules", () => {
  const rule = and(sourceIs("github"), not(headerEquals("x-event", "ping")))
  expect(evaluate(rule, push)).toBe(true)
  expect(evaluate(rule, ping)).toBe(false)
  expect(evaluate(rule, stripe)).toBe(false)
  expect(evaluate(or(sourceIs("stripe"), headerEquals("x-event", "ping")), ping)).toBe(true)
  expect(evaluate(or(sourceIs("stripe"), headerEquals("x-event", "ping")), push)).toBe(false)
})

test("empty And is true and empty Or is false", () => {
  expect(evaluate(and(), stripe)).toBe(true)
  expect(evaluate(or(), stripe)).toBe(false)
  expect(evaluate(not(or()), stripe)).toBe(true)
})

test("describe renders leaves and nesting", () => {
  expect(describe(sourceIs("github"))).toBe("source = github")
  expect(describe(headerEquals("x-event", "push"))).toBe("header x-event = push")
  const rule = and(sourceIs("github"), not(headerEquals("x-event", "ping")))
  expect(describe(rule)).toBe("(source = github and not header x-event = ping)")
  expect(describe(or(sourceIs("a"), and(sourceIs("b"), sourceIs("c"))))).toBe(
    "(source = a or (source = b and source = c))",
  )
  expect(describe(and())).toBe("true")
  expect(describe(or())).toBe("false")
})

test("two booleans give four states, one of them illegal", () => {
  const all = [false, true].flatMap((running) => [false, true].map((failed) => ({ running, failed })))
  expect(all.length).toBe(4)
  const legal = all.map(fromFlags).filter((s) => s !== undefined)
  expect(legal.length).toBe(3)
  expect(fromFlags({ running: true, failed: true })).toBe(undefined)
  expect(fromFlags({ running: false, failed: false })).toEqual({ _tag: "Pending" })
  expect(fromFlags({ running: true, failed: false })).toEqual({ _tag: "Running" })
  expect(fromFlags({ running: false, failed: true })).toEqual({ _tag: "Failed" })
})
