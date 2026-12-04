import { expect, test } from "bun:test"
import {
  concatAll,
  contramap,
  ordJob,
  ordMonoid,
  ordNumber,
  recordMonoid,
  reverse,
  sortBy,
  statsMonoid,
  sumMonoid,
  maxMonoid,
  type Monoid,
  type Ord,
  type QueuedJob,
  type SourceStats,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type ContramapType = Expect<Equal<ReturnType<typeof contramap<number, QueuedJob>>, Ord<QueuedJob>>>
export type StatsType = Expect<Equal<typeof statsMonoid, Monoid<SourceStats>>>
export function typeChecks() {
  // @ts-expect-error: a Monoid<number> cannot combine strings
  concatAll(sumMonoid)(["a", "b"])
  // @ts-expect-error: the projection must give the type the Ord compares
  contramap(ordNumber, (j: QueuedJob) => j.id)
  const sorted = sortBy(ordJob)([])
  const checked: Expect<Equal<typeof sorted, QueuedJob[]>> = true
  return checked
}

const j = (id: string, priority: number, queuedAt: number): QueuedJob => ({ id, priority, queuedAt })
const stats = (received: number, failed: number, slowestMs: number): SourceStats => ({ received, failed, slowestMs })

test("contramap and reverse derive new orders without new comparison code", () => {
  const byPriority = contramap(ordNumber, (x: QueuedJob) => x.priority)
  expect(byPriority.compare(j("a", 1, 0), j("b", 2, 0))).toBe(-1)
  expect(reverse(byPriority).compare(j("a", 1, 0), j("b", 2, 0))).toBe(1)
  expect(byPriority.equals(j("a", 1, 0), j("b", 1, 9))).toBe(true)
})

test("ordMonoid breaks ties with the next order and its empty never decides", () => {
  const m = ordMonoid<QueuedJob>()
  const byPriority = contramap(ordNumber, (x: QueuedJob) => x.priority)
  const byTime = contramap(ordNumber, (x: QueuedJob) => x.queuedAt)
  const both = m.concat(byPriority, byTime)
  expect(both.compare(j("a", 1, 5), j("b", 1, 9))).toBe(-1)
  expect(both.compare(j("a", 2, 5), j("b", 1, 9))).toBe(1)
  expect(m.concat(m.empty, byTime).compare(j("a", 1, 5), j("b", 1, 9))).toBe(-1)
  expect(m.concat(byTime, m.empty).compare(j("a", 1, 9), j("b", 1, 5))).toBe(1)
})

test("sortBy(ordJob): priority desc, then queuedAt asc, then id, on a copy", () => {
  const input = [j("c", 1, 1), j("b", 5, 9), j("a", 5, 9), j("d", 5, 2), j("e", 1, 0)]
  const snapshot = [...input]
  expect(sortBy(ordJob)(input).map((x) => x.id)).toEqual(["d", "a", "b", "e", "c"])
  expect(input).toEqual(snapshot)
})

test("concatAll folds with the neutral element, so [] is safe", () => {
  expect(concatAll(sumMonoid)([1, 2, 3])).toBe(6)
  expect(concatAll(sumMonoid)([])).toBe(0)
  expect(concatAll(maxMonoid)([3, 9, 4])).toBe(9)
  expect(concatAll(maxMonoid)([-5])).toBe(-5)
  expect(concatAll(maxMonoid)([])).toBe(-Infinity)
})

test("statsMonoid adds counts and keeps the slowest", () => {
  expect(statsMonoid.concat(stats(2, 1, 40), stats(3, 0, 90))).toEqual(stats(5, 1, 90))
  expect(statsMonoid.concat(statsMonoid.empty, stats(1, 1, 7))).toEqual(stats(1, 1, 7))
})

test("recordMonoid merges per-source stats without mutating the inputs", () => {
  const m = recordMonoid(statsMonoid)
  const left = { github: stats(2, 0, 10), stripe: stats(1, 1, 30) }
  const right = { stripe: stats(4, 0, 20), slack: stats(1, 0, 5) }
  const merged = concatAll(m)([left, right])
  expect(merged).toEqual({ github: stats(2, 0, 10), stripe: stats(5, 1, 30), slack: stats(1, 0, 5) })
  expect(left).toEqual({ github: stats(2, 0, 10), stripe: stats(1, 1, 30) })
  expect(concatAll(m)([])).toEqual({})
})
