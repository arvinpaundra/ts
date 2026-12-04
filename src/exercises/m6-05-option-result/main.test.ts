import { expect, test } from "bun:test"
import { O, R, err, findSecret, none, ok, pipe, some, verify } from "./main.ts"
import type { Option, RawWebhook, Result } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const secrets = { github: "s3cret", stripe: "whsec" }
const signed = (source: string, body: string, secret: string): RawWebhook => ({
  source,
  headers: { "x-signature": `${secret}:${body.length}` },
  body,
})

test("Option combinators", () => {
  expect(O.fromNullable(null)).toEqual(none)
  expect(O.fromNullable(undefined)).toEqual(none)
  expect(O.fromNullable(0)).toEqual(some(0))
  expect(O.fromNullable("")).toEqual(some(""))
  expect(pipe(some(2), O.map((n) => n + 1))).toEqual(some(3))
  expect(pipe(none, O.map((n: number) => n + 1))).toEqual(none)
  expect(pipe(some(2), O.flatMap((n) => (n > 5 ? some(n) : none)))).toEqual(none)
  expect(pipe(some("a"), O.getOrElse(() => "z"))).toBe("a")
  expect(pipe(none, O.getOrElse(() => "z"))).toBe("z")
  expect(pipe(some(2), O.match(() => "none", (n) => `got ${n}`))).toBe("got 2")
  expect(pipe(none, O.match(() => "none", (n: number) => `got ${n}`))).toBe("none")
})

test("Result combinators", () => {
  expect(pipe(ok(1), R.map((n) => n + 1))).toEqual(ok(2))
  expect(pipe(err("e"), R.map((n: number) => n + 1))).toEqual(err("e"))
  expect(pipe(err("e"), R.mapError((s: string) => s.length))).toEqual(err(1))
  expect(pipe(ok(1), R.mapError((s: string) => s.length))).toEqual(ok(1))
  expect(pipe(ok(1), R.flatMap((n) => (n > 5 ? ok(n) : err("small"))))).toEqual(err("small"))
  expect(pipe(err("first"), R.flatMap((n: number) => err("second")))).toEqual(err("first"))
  expect(pipe(err("e"), R.getOrElse(() => 0))).toBe(0)
  expect(pipe(ok(5), R.getOrElse(() => 0))).toBe(5)
  expect(pipe(ok(5), R.match((e: string) => e, (n) => `n=${n}`))).toBe("n=5")
  expect(pipe(none, R.fromOption(() => "missing"))).toEqual(err("missing"))
  expect(pipe(some(1), R.fromOption(() => "missing"))).toEqual(ok(1))
})

test("findSecret returns None for an unknown source", () => {
  expect(findSecret(secrets, "github")).toEqual(some("s3cret"))
  expect(findSecret(secrets, "gitlab")).toEqual(none)
})

test("verify accepts a correct signature", () => {
  const w = signed("github", "hello", "s3cret")
  expect(verify(secrets)(w)).toEqual(ok(w))
})

test("verify reports each failure with its own tag", () => {
  expect(verify(secrets)(signed("gitlab", "x", "k"))).toEqual(err({ _tag: "UnknownSource", source: "gitlab" }))
  expect(verify(secrets)({ source: "github", headers: {}, body: "x" })).toEqual(err({ _tag: "MissingSignature" }))
  expect(verify(secrets)(signed("github", "hello", "wrong"))).toEqual(err({ _tag: "BadSignature" }))
})

test("the source is checked before the header", () => {
  expect(verify(secrets)({ source: "nope", headers: {}, body: "" })).toEqual(err({ _tag: "UnknownSource", source: "nope" }))
})

export function typeChecks() {
  const o = pipe(some(1), O.map(String))
  type MapOption = Expect<Equal<typeof o, Option<string>>>
  const r = pipe(ok(1) as Result<number, "A">, R.flatMap((n): Result<string, "B"> => ok(String(n))))
  type FlatMapUnion = Expect<Equal<typeof r, Result<string, "A" | "B">>>
  const nested: Option<Option<number>> = some(none)
  type Nested = Expect<Equal<typeof nested, Option<Option<number>>>>
}
