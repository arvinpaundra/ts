import { expect, test } from "bun:test"
import { retry, settle, TimeoutError, withTimeout } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const fakeSleep = () => {
  const delays: number[] = []
  return { delays, sleep: (ms: number) => (delays.push(ms), Promise.resolve()) }
}

const flaky = (failures: number) => {
  let calls = 0
  return {
    calls: () => calls,
    task: async () => {
      calls++
      if (calls <= failures) throw new Error(`fail ${calls}`)
      return "done"
    },
  }
}

const typed = retry(() => Promise.resolve(1), { attempts: 2, delayMs: () => 0, sleep: () => Promise.resolve() })
export type RetryKeepsT = Expect<Equal<typeof typed, Promise<number>>>
const timed = withTimeout(Promise.resolve("x"), 10)
export type TimeoutKeepsT = Expect<Equal<typeof timed, Promise<string>>>
const settled = settle([() => Promise.resolve(1), () => Promise.resolve(2)])
export type SettleKeepsT = Expect<Equal<typeof settled, Promise<{ ok: number[]; failed: unknown[] }>>>
export type TagIsLiteral = Expect<Equal<TimeoutError["_tag"], "TimeoutError">>
// @ts-expect-error: a task must return a promise
retry(() => 1, { attempts: 1, delayMs: () => 0, sleep: () => Promise.resolve() })

test("withTimeout resolves with the value", async () => {
  expect(await withTimeout(Promise.resolve(7), 50)).toBe(7)
})
test("withTimeout rejects with TimeoutError", async () => {
  let caught: unknown
  try {
    await withTimeout(new Promise<number>(() => {}), 20)
  } catch (e) {
    caught = e
  }
  expect(caught instanceof TimeoutError).toBe(true)
  expect(caught instanceof TimeoutError && caught.ms).toBe(20)
  expect(caught instanceof TimeoutError && caught._tag).toBe("TimeoutError")
  expect(caught instanceof Error && caught.message).toBe("timed out after 20ms")
})
test("withTimeout passes the task's own rejection through", async () => {
  let caught: unknown
  try {
    await withTimeout(Promise.reject(new Error("boom")), 50)
  } catch (e) {
    caught = e
  }
  expect(caught instanceof TimeoutError).toBe(false)
  expect(caught instanceof Error && caught.message).toBe("boom")
})

test("retry returns the first success without sleeping", async () => {
  const { delays, sleep } = fakeSleep()
  const f = flaky(0)
  expect(await retry(f.task, { attempts: 3, delayMs: (n) => n * 100, sleep })).toBe("done")
  expect(f.calls()).toBe(1)
  expect(delays).toEqual([])
})
test("retry makes `attempts` calls in total and sleeps between them", async () => {
  const { delays, sleep } = fakeSleep()
  const f = flaky(2)
  expect(await retry(f.task, { attempts: 3, delayMs: (n) => n * 100, sleep })).toBe("done")
  expect(f.calls()).toBe(3)
  expect(delays).toEqual([100, 200])
})
test("retry rethrows the last error and does not sleep after it", async () => {
  const { delays, sleep } = fakeSleep()
  const f = flaky(10)
  let caught: unknown
  try {
    await retry(f.task, { attempts: 3, delayMs: (n) => n * 10, sleep })
  } catch (e) {
    caught = e
  }
  expect(caught instanceof Error && caught.message).toBe("fail 3")
  expect(f.calls()).toBe(3)
  expect(delays).toEqual([10, 20])
})
test("retry with attempts 1 calls once", async () => {
  const { delays, sleep } = fakeSleep()
  const f = flaky(1)
  let caught: unknown
  try {
    await retry(f.task, { attempts: 1, delayMs: () => 5, sleep })
  } catch (e) {
    caught = e
  }
  expect(caught instanceof Error && caught.message).toBe("fail 1")
  expect(f.calls()).toBe(1)
  expect(delays).toEqual([])
})
test("retry stops at once when shouldRetry says no", async () => {
  const { delays, sleep } = fakeSleep()
  const f = flaky(10)
  let caught: unknown
  try {
    await retry(f.task, { attempts: 5, delayMs: () => 5, sleep, shouldRetry: () => false })
  } catch (e) {
    caught = e
  }
  expect(caught instanceof Error && caught.message).toBe("fail 1")
  expect(f.calls()).toBe(1)
  expect(delays).toEqual([])
})
test("retry asks shouldRetry about each error", async () => {
  const { sleep } = fakeSleep()
  const f = flaky(10)
  const seen: string[] = []
  try {
    await retry(f.task, {
      attempts: 5,
      delayMs: () => 1,
      sleep,
      shouldRetry: (e) => (seen.push(e instanceof Error ? e.message : "?"), seen.length < 2),
    })
  } catch {}
  expect(seen).toEqual(["fail 1", "fail 2"])
  expect(f.calls()).toBe(2)
})

test("settle splits successes and failures in order", async () => {
  const r = await settle<number>([
    () => Promise.resolve(1),
    () => Promise.reject(new Error("a")),
    () => Promise.resolve(3),
    () => Promise.reject(new Error("b")),
  ])
  expect(r.ok).toEqual([1, 3])
  expect(r.failed.map((e) => (e instanceof Error ? e.message : "?"))).toEqual(["a", "b"])
})
test("settle of nothing is empty", async () => {
  expect(await settle([])).toEqual({ ok: [], failed: [] })
})
test("settle starts every task before waiting", async () => {
  const started: number[] = []
  const task = (n: number) => () => {
    started.push(n)
    return new Promise<number>((resolve) => resolve(n))
  }
  const p = settle([task(1), task(2), task(3)])
  expect(started).toEqual([1, 2, 3])
  await p
})
