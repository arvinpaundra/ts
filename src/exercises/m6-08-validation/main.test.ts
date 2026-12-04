import { expect, test } from "bun:test"
import { all, fail, ok, struct, validateName, validateRetries, validateSource } from "./main.ts"
import type { Source, SourceInput, Validation } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const good: SourceInput = { name: "github", url: "https://hooks.example.com/gh", retries: 3, secret: "s3cretvalue" }

test("a valid input becomes a Source, with the name trimmed", () => {
  const expected: Source = { ...good, name: "github" }
  expect(validateSource({ ...good, name: "  github " })).toEqual(ok(expected))
})

test("one bad field reports one error", () => {
  expect(validateSource({ ...good, retries: 11 })).toEqual(fail("retries", "retries must be an integer from 0 to 10"))
})

test("every bad field is reported, in field order", () => {
  expect(validateSource({ name: "", url: "http://x", retries: 1.5, secret: "short" })).toEqual({
    ok: false,
    error: [
      { field: "name", message: "name must be 1-32 characters" },
      { field: "url", message: "url must start with https://" },
      { field: "retries", message: "retries must be an integer from 0 to 10" },
      { field: "secret", message: "secret must be at least 8 characters" },
    ],
  })
})

test("struct collects errors from every failing field", () => {
  const r = struct({ a: ok(1), b: fail("b", "bad b"), c: fail("c", "bad c") })
  expect(r).toEqual({ ok: false, error: [{ field: "b", message: "bad b" }, { field: "c", message: "bad c" }] })
  expect(struct({ a: ok(1), b: ok("x") })).toEqual(ok({ a: 1, b: "x" }))
})

test("all validates every element", () => {
  expect(all([validateRetries(1), validateRetries(2)])).toEqual(ok([1, 2]))
  expect(all([validateRetries(-1), validateRetries(2), validateRetries(99)])).toEqual({
    ok: false,
    error: [
      { field: "retries", message: "retries must be an integer from 0 to 10" },
      { field: "retries", message: "retries must be an integer from 0 to 10" },
    ],
  })
})

test("the cross-field rule runs only when every field is valid", () => {
  expect(validateSource({ ...good, secret: "my-github-secret" })).toEqual(fail("secret", "secret must not contain the name"))
  expect(validateSource({ ...good, name: "gh", secret: "gh" })).toEqual(fail("secret", "secret must be at least 8 characters"))
})

export function typeChecks() {
  const s = struct({ a: validateName("x"), n: validateRetries(1) })
  type Struct = Expect<Equal<typeof s, Validation<{ readonly a: string; readonly n: number }>>>
  const v = validateSource(good)
  type Out = Expect<Equal<typeof v, Validation<Source>>>
  if (!v.ok) {
    const first: string = v.error[0].message
  }
}
