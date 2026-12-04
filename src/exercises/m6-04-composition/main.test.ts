import { expect, test } from "bun:test"
import { capBody, dropHopByHop, flow, lowercaseSource, normalize, pipe, trimSource } from "./main.ts"
import type { RawWebhook } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const raw: RawWebhook = {
  source: "  GitHub ",
  headers: { Connection: "keep-alive", "Content-Type": "application/json", "Transfer-Encoding": "chunked", "x-id": "7" },
  body: "0123456789",
}

export type NormalizeType = Expect<Equal<ReturnType<typeof normalize>, (w: RawWebhook) => RawWebhook>>

test("trimSource and lowercaseSource change only the source", () => {
  expect(trimSource(raw)).toEqual({ ...raw, source: "GitHub" })
  expect(lowercaseSource(trimSource(raw)).source).toBe("github")
  expect(lowercaseSource(raw).body).toBe(raw.body)
})

test("dropHopByHop removes hop-by-hop headers in any letter case and keeps the rest", () => {
  expect(dropHopByHop(raw).headers).toEqual({ "Content-Type": "application/json", "x-id": "7" })
  expect(dropHopByHop({ ...raw, headers: { UPGRADE: "h2c", "Keep-Alive": "5" } }).headers).toEqual({})
})

test("capBody cuts long bodies and returns the same object for short ones", () => {
  expect(capBody(4)(raw).body).toBe("0123")
  expect(capBody(10)(raw)).toBe(raw)
  expect(capBody(99)(raw)).toBe(raw)
})

test("capBody is data-last, so it works as a pipe step", () => {
  expect(pipe(raw, capBody(3)).body).toBe("012")
  expect(pipe(raw, trimSource, capBody(2)).source).toBe("GitHub")
})

test("normalize runs every rule in order", () => {
  expect(normalize(5)(raw)).toEqual({
    source: "github",
    headers: { "Content-Type": "application/json", "x-id": "7" },
    body: "01234",
  })
})

test("normalize does not change its input", () => {
  const copy = structuredClone(raw)
  normalize(3)(raw)
  expect(raw).toEqual(copy)
})

test("the pipeline is built with flow, so it can be reused", () => {
  const both = flow(trimSource, lowercaseSource)
  expect(both(raw).source).toBe("github")
  expect(normalize(1)(raw)).toEqual(normalize(1)(raw))
})
