import { expect, test } from "bun:test"
import fc from "fast-check"
import { FIELDS, ruleArb, type Rule } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type RuleArbIsTyped = Expect<Equal<typeof ruleArb, fc.Arbitrary<Rule>>>

function depth(rule: Rule): number {
  switch (rule.kind) {
    case "eq":
      return 0
    case "not":
      return 1 + depth(rule.rule)
    case "and":
    case "or":
      return 1 + Math.max(...rule.rules.map(depth))
  }
}

function size(rule: Rule): number {
  switch (rule.kind) {
    case "eq":
      return 1
    case "not":
      return 1 + size(rule.rule)
    case "and":
    case "or":
      return 1 + rule.rules.reduce((n, r) => n + size(r), 0)
  }
}

function wellFormed(rule: Rule): boolean {
  switch (rule.kind) {
    case "eq":
      return FIELDS.some((f) => f === rule.field) && rule.value.length >= 1 && rule.value.length <= 8
    case "not":
      return wellFormed(rule.rule)
    case "and":
    case "or":
      return rule.rules.length >= 1 && rule.rules.length <= 3 && rule.rules.every(wellFormed)
  }
}

function hasNot(rule: Rule): boolean {
  switch (rule.kind) {
    case "eq":
      return false
    case "not":
      return true
    case "and":
    case "or":
      return rule.rules.some(hasNot)
  }
}

const sample = fc.sample(ruleArb, { numRuns: 2000, seed: 7 })

test("every generated rule is well formed", () => {
  expect(sample.every(wellFormed)).toBe(true)
})

test("all four kinds are generated", () => {
  const kinds = new Set(sample.map((r) => r.kind))
  expect([...kinds].sort()).toEqual(["and", "eq", "not", "or"])
})

test("rules are nested, and never deeper than 3", () => {
  const depths = sample.map(depth)
  expect(Math.max(...depths)).toBe(3)
})

test("about half of the root rules are eq, and the other kinds share the rest", () => {
  const share = (kind: Rule["kind"]): number => sample.filter((r) => r.kind === kind).length / sample.length
  expect(share("eq")).toBeGreaterThan(0.4)
  for (const kind of ["not", "and", "or"] as const) {
    expect(share(kind)).toBeGreaterThan(0.1)
    expect(share(kind)).toBeLessThan(0.25)
  }
})

test("a failing property shrinks to a small counter-example", () => {
  for (const seed of [1, 2, 3, 42]) {
    const result = fc.check(
      fc.property(ruleArb, (rule) => !hasNot(rule)),
      { seed }
    )
    expect(result.failed).toBe(true)
    const [counterExample] = result.counterexample ?? []
    expect(counterExample === undefined ? 99 : size(counterExample)).toBeLessThanOrEqual(3)
  }
})
