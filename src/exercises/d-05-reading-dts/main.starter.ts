// Relay routes jobs with a rule tree: `eq` compares a field, `not`, `and` and `or` combine rules.
// Property tests for the router need random rules, and the tree is recursive, so a plain
// fc.record can't build it. Write `ruleArb` using only fast-check's own declarations:
// open node_modules/fast-check/lib/fast-check.d.ts and read `letrec` and `oneof`.
//
// Rules:
// - ruleArb generates every kind of rule: eq, not, and, or.
// - `eq` has a field from FIELDS and a value of 1 to 8 characters. `and` and `or` hold 1 to 3 rules.
// - No rule is deeper than 3 (an `eq` has depth 0, `not` adds 1, `and`/`or` add 1 to their deepest child).
// - About half of the rules at the root are `eq`, and `not`, `and`, `or` share the rest equally
//   (weights, see WeightedArbitrary).
// - When a property fails, the shrunk counter-example is small. Read the doc comment on the
//   constraint that "allows to shrink trees" and note what it says about the FIRST arbitrary.
import fc from "fast-check"

export const FIELDS = ["kind", "source", "region"] as const
export type Field = (typeof FIELDS)[number]

export interface Eq {
  readonly kind: "eq"
  readonly field: Field
  readonly value: string
}
export interface Not {
  readonly kind: "not"
  readonly rule: Rule
}
export interface And {
  readonly kind: "and"
  readonly rules: readonly Rule[]
}
export interface Or {
  readonly kind: "or"
  readonly rules: readonly Rule[]
}
export type Rule = Eq | Not | And | Or

export const ruleArb: fc.Arbitrary<Rule> = fc.constant({ kind: "eq", field: "kind", value: "email" })
