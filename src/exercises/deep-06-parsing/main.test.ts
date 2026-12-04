import { expect, test } from "bun:test"
import {
  compileFilter,
  parseFilter,
  type CompiledFilter,
  type Condition,
  type FilterInput,
  type ParseErrorBrand,
  type ParseFilter,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type EqAst = Expect<
  Equal<ParseFilter<"source == github">, [{ readonly op: "eq"; readonly field: "source"; readonly value: "github" }]>
>
export type FullAst = Expect<
  Equal<
    ParseFilter<"source == github && event in (push, pull)">,
    [
      { readonly op: "eq"; readonly field: "source"; readonly value: "github" },
      { readonly op: "in"; readonly field: "event"; readonly values: ["push", "pull"] },
    ]
  >
>
export type SpacingDoesNotMatter = Expect<
  Equal<ParseFilter<"  event   in(push,pull)  ">, [{ readonly op: "in"; readonly field: "event"; readonly values: ["push", "pull"] }]>
>
export type Input = Expect<
  Equal<FilterInput<ParseFilter<"source == github && event in (push, pull)">>, { source: string; event: string }>
>
export type Compiled = Expect<
  Equal<CompiledFilter<"source == github && event in (push, pull)">, (event: { source: string; event: string }) => boolean>
>
export type BadToken = Expect<ParseFilter<"source = github"> extends ParseErrorBrand ? true : false>
export type BadList = Expect<ParseFilter<"event in (push, pull"> extends ParseErrorBrand ? true : false>
export type Trailing = Expect<ParseFilter<"source == github &&"> extends ParseErrorBrand ? true : false>
export type BadChar = Expect<ParseFilter<"source == git#hub"> extends ParseErrorBrand ? true : false>
export type NotCondition = Expect<ParseFilter<"source == github"> extends readonly Condition[] ? true : false>

export function typeChecks() {
  const keep = compileFilter("source == github && event in (push, pull)")
  keep({ source: "github", event: "push" })
  // @ts-expect-error: event is required by the filter
  keep({ source: "github" })
  // @ts-expect-error: a malformed filter compiles to an error type, not a function
  compileFilter("source = github")({ source: "github" })
}

test("parseFilter reads an equality", () => {
  expect(parseFilter("source == github")).toEqual([{ op: "eq", field: "source", value: "github" }])
})

test("parseFilter reads in-lists and conjunctions", () => {
  expect(parseFilter("source == github && event in (push, pull)")).toEqual([
    { op: "eq", field: "source", value: "github" },
    { op: "in", field: "event", values: ["push", "pull"] },
  ])
  expect(parseFilter("  event   in(push,pull)  ")).toEqual([{ op: "in", field: "event", values: ["push", "pull"] }])
})

test("parseFilter rejects malformed filters", () => {
  expect(() => parseFilter("source = github")).toThrow("invalid filter")
  expect(() => parseFilter("event in (push, pull")).toThrow("invalid filter")
  expect(() => parseFilter("source == github &&")).toThrow("invalid filter")
  expect(() => parseFilter("")).toThrow("invalid filter")
})

test("compileFilter matches events", () => {
  const keep = compileFilter("source == github && event in (push, pull)")
  expect(keep({ source: "github", event: "push" })).toBe(true)
  expect(keep({ source: "github", event: "pull" })).toBe(true)
  expect(keep({ source: "github", event: "issue" })).toBe(false)
  expect(keep({ source: "stripe", event: "push" })).toBe(false)
})

test("compileFilter throws on a malformed filter at runtime too", () => {
  expect(() => compileFilter("source ==")).toThrow("invalid filter")
})
