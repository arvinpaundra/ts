import { expect, test } from "bun:test"
import { backoffSchedule, capAt, filter, lazy, map, take, toArray } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type LazyType = Expect<Equal<ReturnType<typeof lazy<number>>, () => number>>
export type MapType = Expect<Equal<ReturnType<ReturnType<typeof map<number, string>>>, Generator<string, void, unknown>>>
export type ScheduleType = Expect<Equal<ReturnType<typeof backoffSchedule>, Generator<number, never, unknown>>>
export function typeChecks() {
  // @ts-expect-error: a number is not iterable
  take<number>(2)(5)
  // @ts-expect-error: the predicate gets a number, not a string
  filter((s: string) => s.length > 0)([1, 2])
}

function first<A>(xs: Iterable<A>, cap: number): A[] {
  const out: A[] = []
  for (const x of xs) {
    out.push(x)
    if (out.length >= cap) break
  }
  return out
}

function counter() {
  const state = { pulled: 0 }
  function* source(): Generator<number, never, unknown> {
    let n = 0
    while (true) {
      state.pulled++
      yield n++
    }
  }
  return { state, source }
}

test("lazy runs the thunk once, on first use, and never if unused", () => {
  let runs = 0
  const config = lazy(() => {
    runs++
    return { url: "redis://localhost" }
  })
  expect(runs).toBe(0)
  const a = config()
  const b = config()
  expect(runs).toBe(1)
  expect(a === b).toBe(true)
})

test("lazy does not cache a throw, so the next call tries again", () => {
  let runs = 0
  const flaky = lazy(() => {
    runs++
    if (runs === 1) throw new Error("not yet")
    return "ready"
  })
  expect(() => flaky()).toThrow("not yet")
  expect(flaky()).toBe("ready")
  expect(flaky()).toBe("ready")
  expect(runs).toBe(2)
})

test("map and filter do nothing until read, and take pulls exactly n", () => {
  const { state, source } = counter()
  const evens = take<number>(3)(filter((n: number) => n % 2 === 0)(map((n: number) => n * 3)(source())))
  expect(state.pulled).toBe(0)
  expect(first(evens, 10)).toEqual([0, 6, 12])
  expect(state.pulled).toBe(5)
})

test("take(0) pulls nothing and take stops without peeking", () => {
  const zero = counter()
  expect(first(take<number>(0)(zero.source()), 5)).toEqual([])
  expect(zero.state.pulled).toBe(0)
  const two = counter()
  expect(first(take<number>(2)(two.source()), 5)).toEqual([0, 1])
  expect(two.state.pulled).toBe(2)
})

test("map and filter work on finite arrays too", () => {
  expect(toArray(map((n: number) => n + 1)([1, 2, 3]))).toEqual([2, 3, 4])
  expect(toArray(filter((n: number) => n > 1)([1, 2, 3]))).toEqual([2, 3])
  expect(toArray(take<string>(5)(["a", "b"]))).toEqual(["a", "b"])
})

test("backoffSchedule is an infinite plan you cut with take", () => {
  expect(first(take<number>(5)(backoffSchedule(100)), 10)).toEqual([100, 200, 400, 800, 1600])
  expect(first(take<number>(3)(backoffSchedule(10, 3)), 10)).toEqual([10, 30, 90])
})

test("capAt limits every delay in the plan", () => {
  const plan = take<number>(6)(capAt(1000)(backoffSchedule(100)))
  expect(first(plan, 10)).toEqual([100, 200, 400, 800, 1000, 1000])
})
