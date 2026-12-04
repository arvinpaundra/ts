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

export const ruleArb: fc.Arbitrary<Rule> = fc.letrec<{ rule: Rule; eq: Eq; not: Not; and: And; or: Or }>((tie) => ({
  rule: fc.oneof(
    { maxDepth: 3, withCrossShrink: true },
    { weight: 3, arbitrary: tie("eq") },
    { weight: 1, arbitrary: tie("not") },
    { weight: 1, arbitrary: tie("and") },
    { weight: 1, arbitrary: tie("or") }
  ),
  eq: fc.record({
    kind: fc.constant<"eq">("eq"),
    field: fc.constantFrom(...FIELDS),
    value: fc.string({ minLength: 1, maxLength: 8 })
  }),
  not: fc.record({ kind: fc.constant<"not">("not"), rule: tie("rule") }),
  and: fc.record({ kind: fc.constant<"and">("and"), rules: fc.array(tie("rule"), { minLength: 1, maxLength: 3 }) }),
  or: fc.record({ kind: fc.constant<"or">("or"), rules: fc.array(tie("rule"), { minLength: 1, maxLength: 3 }) })
})).rule
