import { expect, test } from "bun:test"
import {
  array,
  literal,
  number,
  object,
  parseWebhook,
  string,
  union,
  type Infer,
  type Webhook,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const point = object({ x: number, label: string })
export type PointType = Expect<Equal<Infer<typeof point>, { x: number; label: string }>>
export type ListType = Expect<Equal<Infer<ReturnType<typeof array<string>>>, string[]>>
const level = union(literal("info"), literal("error"))
export type LevelType = Expect<Equal<Infer<typeof level>, "info" | "error">>
export type WebhookType = Expect<
  Equal<
    Webhook,
    {
      delivery: string
      source: "ci" | "cron"
      items: { id: string; status: "queued" | "running" | "done" | "failed"; attempts: number }[]
    }
  >
>

export function misuse(webhook: Webhook) {
  // @ts-expect-error: "status" is not "paused"
  const bad: Webhook["items"][number]["status"] = "paused"
  // @ts-expect-error: the decoded type has no `owner` key
  return [bad, webhook.owner]
}

const good = (items: unknown) => JSON.stringify({ delivery: "d1", source: "ci", items })
const item: Webhook["items"][number] = { id: "j1", status: "queued", attempts: 0 }

test("string and number check the type, number rejects NaN", () => {
  expect(string("a", "x")).toEqual({ ok: true, value: "a" })
  expect(string(5, "x")).toEqual({ ok: false, error: "x: expected string" })
  expect(number(5, "x")).toEqual({ ok: true, value: 5 })
  expect(number("5", "x")).toEqual({ ok: false, error: "x: expected number" })
  expect(number(Number.NaN, "x")).toEqual({ ok: false, error: "x: expected number" })
})

test("literal is exact", () => {
  expect(literal("ci")("ci", "x")).toEqual({ ok: true, value: "ci" })
  expect(literal("ci")("cron", "x")).toEqual({ ok: false, error: 'x: expected "ci"' })
  expect(literal(1)("1", "x")).toEqual({ ok: false, error: "x: expected 1" })
})

test("array reports the index of the bad element", () => {
  expect(array(number)([1, 2], "n")).toEqual({ ok: true, value: [1, 2] })
  expect(array(number)([1, "2", 3], "n")).toEqual({ ok: false, error: "n[1]: expected number" })
  expect(array(number)({}, "n")).toEqual({ ok: false, error: "n: expected array" })
})

test("object reports the path of the bad field, and a missing field fails", () => {
  expect(point({ x: 1, label: "a" }, "p")).toEqual({ ok: true, value: { x: 1, label: "a" } })
  expect(point({ x: "1", label: "a" }, "p")).toEqual({ ok: false, error: "p.x: expected number" })
  expect(point({ x: 1 }, "p")).toEqual({ ok: false, error: "p.label: expected string" })
  expect(point(null, "p")).toEqual({ ok: false, error: "p: expected object" })
  expect(point([], "p")).toEqual({ ok: false, error: "p: expected object" })
})

test("object drops keys that are not in the shape", () => {
  expect(point({ x: 1, label: "a", admin: true }, "p")).toEqual({ ok: true, value: { x: 1, label: "a" } })
})

test("an inherited key does not count as present", () => {
  const input = Object.create({ x: 1, label: "a" })
  expect(point(input, "p")).toEqual({ ok: false, error: "p.x: expected number" })
})

test("union takes the first variant that matches", () => {
  expect(level("error", "l")).toEqual({ ok: true, value: "error" })
  expect(level("debug", "l")).toEqual({ ok: false, error: "l: no variant matched" })
})

test("parseWebhook decodes a good body", () => {
  expect(parseWebhook(good([item]))).toEqual({
    ok: true,
    value: { delivery: "d1", source: "ci", items: [item] },
  })
})

test("parseWebhook names the exact path of the first problem", () => {
  expect(parseWebhook(good([item, item, { ...item, id: 7 }]))).toEqual({
    ok: false,
    error: "body.items[2].id: expected string",
  })
  expect(parseWebhook(good([{ ...item, status: "paused" }]))).toEqual({
    ok: false,
    error: "body.items[0].status: no variant matched",
  })
  expect(parseWebhook(JSON.stringify({ delivery: "d1", items: [] }))).toEqual({
    ok: false,
    error: "body.source: no variant matched",
  })
  expect(parseWebhook(good("nope"))).toEqual({ ok: false, error: "body.items: expected array" })
})

test("parseWebhook turns bad JSON and non-objects into errors, not exceptions", () => {
  expect(parseWebhook("{oops")).toEqual({ ok: false, error: "body: not valid JSON" })
  expect(parseWebhook("42")).toEqual({ ok: false, error: "body: expected object" })
})
