import { expect, test } from "bun:test"
import { Effect } from "effect"
import { Sandbox } from "./Sandbox.ts"

const run = (main: string, tests: string | null = null) =>
  Effect.gen(function*() {
    return yield* (yield* Sandbox).run({ main, tests })
  }).pipe(Effect.provide(Sandbox.layer), Effect.runPromise)

test("captures console output", async () => {
  const r = await run(`console.log("hi", { a: 1 })`)
  expect(r).toEqual({ logs: [{ level: "log", text: 'hi {"a":1}' }], tests: [], error: null })
})

test("runs tests against main through the bun:test shim", async () => {
  const r = await run(
    `export const add = (a, b) => a + b`,
    `import { test, expect } from "bun:test"\nimport { add } from "./main.ts"\n` +
      `test("adds", () => expect(add(1, 2)).toBe(3))\ntest("fails", () => expect(add(1, 1)).toBe(3))`
  )
  expect(r.tests).toEqual([
    { name: "adds", ok: true, message: null },
    { name: "fails", ok: false, message: "expected 3, got 2" }
  ])
})

test("reports a thrown error", async () => {
  const r = await run(`throw new Error("boom")`)
  expect(r.error).toContain("boom")
})

test("kills an infinite loop after the timeout", async () => {
  const r = await run(`while (true) {}`)
  expect(r.error).toContain("Timed out")
}, 10_000)

test("toEqual ignores key order and undefined keys, like bun", async () => {
  const r = await run(
    `export const job = { status: "running", id: "j1", extra: undefined }`,
    `import { test, expect } from "bun:test"\nimport { job } from "./main.ts"\n` +
      `test("same", () => expect(job).toEqual({ id: "j1", status: "running" }))\n` +
      `test("different", () => expect([job]).toEqual([{ id: "j2", status: "running" }]))`
  )
  expect(r.tests.map((t) => t.ok)).toEqual([true, false])
})
