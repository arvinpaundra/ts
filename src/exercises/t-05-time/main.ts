import { expect } from "bun:test"
import { fakeClock } from "./clock.ts"
import type { MakeBucket } from "./limiter.ts"
import type { Retry } from "./retry.ts"

const takeAll = (take: () => boolean, tries: number): number => {
  let taken = 0
  for (let i = 0; i < tries; i++) if (take()) taken++
  return taken
}

export function checkBucket(make: MakeBucket): void {
  {
    const clock = fakeClock(1_000_000)
    const bucket = make({ capacity: 3, refillPerSec: 2, clock })
    expect(takeAll(() => bucket.tryTake(), 10)).toBe(3)
  }
  {
    const clock = fakeClock()
    const bucket = make({ capacity: 3, refillPerSec: 2, clock })
    takeAll(() => bucket.tryTake(), 3)
    clock.advance(250)
    expect(bucket.tryTake()).toBe(false)
    clock.advance(250)
    expect(bucket.tryTake()).toBe(true)
    expect(bucket.tryTake()).toBe(false)
  }
  {
    const clock = fakeClock()
    const bucket = make({ capacity: 3, refillPerSec: 2, clock })
    takeAll(() => bucket.tryTake(), 3)
    clock.advance(300)
    expect(bucket.tryTake()).toBe(false)
    clock.advance(300)
    expect(bucket.tryTake()).toBe(true)
  }
  {
    const clock = fakeClock()
    const bucket = make({ capacity: 3, refillPerSec: 2, clock })
    takeAll(() => bucket.tryTake(), 3)
    clock.advance(3_600_000)
    expect(takeAll(() => bucket.tryTake(), 10)).toBe(3)
  }
}

export async function checkRetry(retry: Retry): Promise<void> {
  const run = async (failures: number, maxAttempts: number) => {
    const sleeps: number[] = []
    const attempts: number[] = []
    const outcome = await retry(
      async (attempt) => {
        attempts.push(attempt)
        if (attempt <= failures) throw new Error(`fail ${attempt}`)
        return `ok ${attempt}`
      },
      {
        maxAttempts,
        baseMs: 100,
        sleep: async (ms) => {
          sleeps.push(ms)
        },
      },
    ).then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    )
    return { outcome, sleeps, attempts }
  }

  const first = await run(0, 5)
  expect(first.outcome).toEqual({ value: "ok 1" })
  expect(first.attempts).toEqual([1])
  expect(first.sleeps).toEqual([])

  const third = await run(2, 5)
  expect(third.outcome).toEqual({ value: "ok 3" })
  expect(third.attempts).toEqual([1, 2, 3])
  expect(third.sleeps).toEqual([100, 200])

  const never = await run(99, 4)
  expect(never.attempts).toEqual([1, 2, 3, 4])
  expect(never.sleeps).toEqual([100, 200, 400])
  expect(never.outcome).toEqual({ error: new Error("fail 4") })

  const once = await run(99, 1)
  expect(once.attempts).toEqual([1])
  expect(once.sleeps).toEqual([])
}
