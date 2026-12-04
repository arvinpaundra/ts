import { expect, test } from "bun:test"
import { err, indexById, ok, tryParse, type Result } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "failed" | "succeeded"
  readonly queuedAt: number
}

const jobs: readonly Job[] = [
  { id: "j1", status: "queued", queuedAt: 1 },
  { id: "j2", status: "running", queuedAt: 2 },
]

const one = ok(1)
export type OkType = Expect<Equal<typeof one, Result<number, never>>>
const bad = err(new RangeError("x"))
export type ErrType = Expect<Equal<typeof bad, Result<never, RangeError>>>
const index = indexById(jobs)
export type IndexType = Expect<Equal<typeof index, Map<string, Job>>>
const parsed = tryParse("1", (d) => Number(d))
export type ParseType = Expect<Equal<typeof parsed, Result<number, Error>>>
export type DefaultE = Expect<Equal<Result<string>, Result<string, Error>>>
export const okAsResult: Result<number, SyntaxError> = ok(1)
export const errAsResult: Result<number, SyntaxError> = err(new SyntaxError("x"))
// @ts-expect-error: { name } has no string id
indexById([{ name: "x" }])
// @ts-expect-error: id must be a string
indexById([{ id: 1 }])

test("ok wraps a value", () => expect(ok(1)).toEqual({ ok: true, value: 1 }))
test("err wraps an error", () => expect(err("no")).toEqual({ ok: false, error: "no" }))
test("indexById finds jobs by id", () => {
  const found = indexById(jobs).get("j2")
  expect(found?.status).toBe("running")
})
test("indexById keeps the last of duplicate ids", () => {
  const m = indexById([{ id: "a", n: 1 }, { id: "a", n: 2 }])
  expect(m.get("a")?.n).toBe(2)
  expect(m.size).toBe(1)
})
test("tryParse returns the parsed value", () =>
  expect(tryParse("41", (d) => Number(d) + 1)).toEqual({ ok: true, value: 42 }))
test("tryParse reports bad JSON as a SyntaxError", () => {
  const r = tryParse("{ nope", (d) => d)
  expect(r.ok).toBe(false)
  if (!r.ok) expect(r.error instanceof SyntaxError).toBe(true)
})
test("tryParse reports an Error thrown by parse", () => {
  const r = tryParse("1", () => {
    throw new RangeError("too big")
  })
  expect(r.ok).toBe(false)
  if (!r.ok) {
    expect(r.error instanceof RangeError).toBe(true)
    expect(r.error.message).toBe("too big")
  }
})
