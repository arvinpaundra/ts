import { expect, test } from "bun:test"
import { range, repeat, schedule, type Add, type LessThan, type Range, type Subtract, type Tuple } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type SmallTuple = Expect<Equal<Tuple<"x", 3>, ["x", "x", "x"]>>
export type EmptyTuple = Expect<Equal<Tuple<string, 0>, []>>
export type WideTuple = Expect<Equal<Tuple<string, number>, string[]>>
export type BigTuple = Expect<Equal<Tuple<unknown, 500>["length"], 500>>
export type AddSmall = Expect<Equal<Add<2, 3>, 5>>
export type AddBig = Expect<Equal<Add<400, 300>, 700>>
export type SubSmall = Expect<Equal<Subtract<5, 2>, 3>>
export type SubBig = Expect<Equal<Subtract<500, 123>, 377>>
export type SubNegative = Expect<Equal<Subtract<3, 5>, never>>
export type LessSmall = Expect<Equal<LessThan<2, 3>, true>>
export type LessEqual = Expect<Equal<LessThan<3, 3>, false>>
export type LessBig = Expect<Equal<LessThan<499, 500>, true>>
export type LessBigFalse = Expect<Equal<LessThan<500, 499>, false>>
export type RangeSmall = Expect<Equal<Range<1, 3>, 1 | 2 | 3>>
export type RangeSingle = Expect<Equal<Range<0, 0>, 0>>
export type RangeBackwards = Expect<Equal<Range<5, 2>, never>>
export type RangeBigHasEnd = Expect<Equal<500 extends Range<1, 500> ? true : false, true>>
export type RangeBigHasNoNext = Expect<Equal<501 extends Range<1, 500> ? true : false, false>>
export type RangeBigHasNoZero = Expect<Equal<0 extends Range<1, 500> ? true : false, false>>
type TwoStep = { readonly attempt: 1 | 2; readonly delayMs: number }
export type ScheduleShape = Expect<Equal<ReturnType<typeof schedule<2>>, [TwoStep, TwoStep]>>

export function typeChecks() {
  const three = repeat("x", 3)
  // @ts-expect-error: a three-tuple has no index 3
  three[3]
  const plan = schedule(3, 100)
  // @ts-expect-error: the plan has exactly three steps
  plan[3]
  // @ts-expect-error: attempt 4 is outside Range<1, 3>
  const bad: Range<1, 3> = 4
  return [bad]
}

test("repeat builds an array of the given length", () => {
  expect(repeat("x", 3)).toEqual(["x", "x", "x"])
  expect(repeat(0, 0)).toEqual([])
  expect(repeat(1, 500).length).toBe(500)
})

test("range is inclusive on both ends", () => {
  expect(range(1, 4)).toEqual([1, 2, 3, 4])
  expect(range(0, 0)).toEqual([0])
  expect(range(5, 2)).toEqual([])
})

test("schedule doubles the delay each attempt", () => {
  expect(schedule(3, 100)).toEqual([
    { attempt: 1, delayMs: 100 },
    { attempt: 2, delayMs: 200 },
    { attempt: 3, delayMs: 400 },
  ])
  expect(schedule(0, 100)).toEqual([])
})
