import { expect, test } from "bun:test"
import { macrotask, predictions, processAll, snippets, yieldEvery } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const typed = processAll([1, 2], (n) => String(n), 1)
export type ProcessAllKeepsR = Expect<Equal<typeof typed, Promise<string[]>>>
export const notRun = () => {
  // @ts-expect-error: a prediction is a list of log lines
  predictions.order = 5
}

test("order: sync code, then microtasks, then timers", async () => {
  expect(await snippets.order()).toEqual([...predictions.order])
})
test("awaiting: an async function runs synchronously up to its first await", async () => {
  expect(await snippets.awaiting()).toEqual([...predictions.awaiting])
})
test("chains: promise chains take turns", async () => {
  expect(await snippets.chains()).toEqual([...predictions.chains])
})
test("timers: microtasks run after each timer callback", async () => {
  expect(await snippets.timers()).toEqual([...predictions.timers])
})

test("yieldEvery yields on every nth call only", async () => {
  let yields = 0
  const tick = yieldEvery(3, () => (yields++, Promise.resolve()))
  for (let i = 0; i < 7; i++) await tick()
  expect(yields).toBe(2)
})
test("yieldEvery rejects n below 1", () => {
  expect(() => yieldEvery(0)).toThrow("n must be at least 1")
})
test("processAll lets timers run in the middle of a batch", async () => {
  const log: string[] = []
  setTimeout(() => log.push("timer"), 0)
  const out = await processAll([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], (i) => (log.push(`w${i}`), i * 2), 4)
  await macrotask()
  expect(out).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18])
  expect(log.indexOf("timer")).toBe(4)
})
