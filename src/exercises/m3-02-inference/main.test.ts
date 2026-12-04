import { expect, test } from "bun:test"
import { defineTopics, route } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const topics = defineTopics(["job.started", "job.failed", "job.done"])
export type Names = Expect<Equal<(typeof topics.names)[number], "job.started" | "job.failed" | "job.done">>
export type Tuple = Expect<Equal<typeof topics.names, readonly ["job.started", "job.failed", "job.done"]>>
export type Asserted = Expect<Equal<ReturnType<typeof topics.assert>, "job.started" | "job.failed" | "job.done">>

const h = (body: unknown) => String(body)
const r = route("/webhooks", h)
export type PathType = Expect<Equal<typeof r.path, "/webhooks">>
export type HandlerType = Expect<Equal<typeof r.handler, (body: unknown) => string>>

export function narrows(x: string) {
  if (topics.is(x)) {
    const t: "job.started" | "job.failed" | "job.done" = x
    return t
  }
  return undefined
}

test("is accepts a known topic", () => expect(topics.is("job.failed")).toBe(true))
test("is rejects an unknown topic", () => expect(topics.is("job.nope")).toBe(false))
test("assert returns a known topic", () => expect(topics.assert("job.done")).toBe("job.done"))
test("assert throws for an unknown topic", () => expect(() => topics.assert("job.nope")).toThrow("unknown topic: job.nope"))
test("route keeps path and handler", () => {
  expect(r.path).toBe("/webhooks")
  expect(r.handler("x")).toBe("x")
})
test("narrows", () => {
  expect(narrows("job.started")).toBe("job.started")
  expect(narrows("other")).toBe(undefined)
})
