import { expect, test } from "bun:test"
import { Aborted, type PollExhausted, poll, type Result, sleep } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type PollResult = Expect<Equal<Awaited<ReturnType<typeof poll<number>>>, Result<number, Aborted | PollExhausted>>>
export type SleepResult = Expect<Equal<ReturnType<typeof sleep>, Promise<Result<void, Aborted>>>>

const fakeTimers = (auto = false) => {
  const delays: number[] = []
  const pending = new Set<() => void>()
  let cancelled = 0
  return {
    delays,
    cancelled: () => cancelled,
    pending: () => pending.size,
    fireAll: () => {
      for (const fn of [...pending]) fn()
    },
    schedule: (ms: number, fn: () => void) => {
      delays.push(ms)
      const run = () => {
        pending.delete(run)
        fn()
      }
      pending.add(run)
      if (auto) queueMicrotask(run)
      return () => {
        if (pending.delete(run)) cancelled++
      }
    },
  }
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const settles = <T>(p: Promise<T>): Promise<T> =>
  Promise.race([
    p,
    tick()
      .then(tick)
      .then(() => {
        throw new Error("still waiting: the abort signal was ignored")
      }),
  ])

test("sleep resolves ok when the timer fires", async () => {
  const timers = fakeTimers()
  const p = sleep(50, new AbortController().signal, timers.schedule)
  expect(timers.delays).toEqual([50])
  timers.fireAll()
  expect(await p).toEqual({ ok: true, value: undefined })
})

test("sleep on an already aborted signal never starts a timer", async () => {
  const timers = fakeTimers()
  const controller = new AbortController()
  controller.abort("stop")
  const r = await settles(sleep(50, controller.signal, timers.schedule))
  expect(r.ok).toBe(false)
  expect(!r.ok && r.error instanceof Aborted).toBe(true)
  expect(!r.ok && r.error.reason).toBe("stop")
  expect(timers.delays).toEqual([])
})

test("sleep aborted while waiting cancels its timer and returns Aborted", async () => {
  const timers = fakeTimers()
  const controller = new AbortController()
  const p = sleep(30_000, controller.signal, timers.schedule)
  expect(timers.pending()).toBe(1)
  controller.abort("shutdown")
  const r = await settles(p)
  expect(!r.ok && r.error._tag).toBe("Aborted")
  expect(!r.ok && r.error.reason).toBe("shutdown")
  expect(timers.cancelled()).toBe(1)
  expect(timers.pending()).toBe(0)
})

test("a timer that already fired is not cancelled by a later abort", async () => {
  const timers = fakeTimers()
  const controller = new AbortController()
  const p = sleep(10, controller.signal, timers.schedule)
  timers.fireAll()
  await p
  controller.abort()
  expect(timers.cancelled()).toBe(0)
})

test("poll returns the first value and sleeps between checks only", async () => {
  const timers = fakeTimers(true)
  let calls = 0
  const r = await poll({
    check: async () => (++calls === 3 ? "ready" : null),
    intervalMs: 10,
    attempts: 5,
    signal: new AbortController().signal,
    schedule: timers.schedule,
  })
  expect(r).toEqual({ ok: true, value: "ready" })
  expect(calls).toBe(3)
  expect(timers.delays).toEqual([10, 10])
})

test("poll reports PollExhausted and does not sleep after the last attempt", async () => {
  const timers = fakeTimers(true)
  const r = await poll({
    check: async () => null,
    intervalMs: 5,
    attempts: 3,
    signal: new AbortController().signal,
    schedule: timers.schedule,
  })
  expect(!r.ok && r.error._tag).toBe("PollExhausted")
  expect(!r.ok && r.error._tag === "PollExhausted" && r.error.attempts).toBe(3)
  expect(timers.delays).toEqual([5, 5])
})

test("poll stops promptly when aborted during a sleep", async () => {
  const timers = fakeTimers()
  const controller = new AbortController()
  let calls = 0
  const p = poll({
    check: async () => (calls++, null),
    intervalMs: 30_000,
    attempts: 10,
    signal: controller.signal,
    schedule: timers.schedule,
  })
  await tick()
  expect(timers.pending()).toBe(1)
  controller.abort("shutdown")
  const r = await settles(p)
  expect(!r.ok && r.error._tag).toBe("Aborted")
  expect(!r.ok && r.error._tag === "Aborted" && r.error.reason).toBe("shutdown")
  expect(calls).toBe(1)
  expect(timers.pending()).toBe(0)
})

test("poll does not check again once the signal is aborted", async () => {
  const timers = fakeTimers(true)
  const controller = new AbortController()
  let calls = 0
  const r = await poll({
    check: async () => {
      calls++
      if (calls === 2) controller.abort("stop")
      return null
    },
    intervalMs: 1,
    attempts: 10,
    signal: controller.signal,
    schedule: timers.schedule,
  })
  expect(!r.ok && r.error._tag).toBe("Aborted")
  expect(calls).toBe(2)
})

test("a check that rejects because of the abort becomes Aborted", async () => {
  const controller = new AbortController()
  const r = await poll<string>({
    check: async (signal) => {
      controller.abort("stop")
      signal.throwIfAborted()
      return null
    },
    intervalMs: 1,
    attempts: 3,
    signal: controller.signal,
    schedule: fakeTimers(true).schedule,
  })
  expect(!r.ok && r.error._tag).toBe("Aborted")
  expect(!r.ok && r.error._tag === "Aborted" && r.error.reason).toBe("stop")
})

test("a check that rejects for another reason is rethrown", async () => {
  let caught: unknown
  try {
    await poll<string>({
      check: async () => {
        throw new Error("upstream down")
      },
      intervalMs: 1,
      attempts: 3,
      signal: new AbortController().signal,
      schedule: fakeTimers(true).schedule,
    })
  } catch (e) {
    caught = e
  }
  expect(caught instanceof Error && caught.message).toBe("upstream down")
})
