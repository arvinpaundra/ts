import { expect, test } from "bun:test"
import { filter, flow, map, pipe, summarize, take } from "./main.ts"
import type { JobEvent, JobFailed } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const events: readonly JobEvent[] = []

const one = pipe(1, (n) => n + 1, String)
export type PipeResult = Expect<Equal<typeof one, string>>
const name: string = "x"
const zero = pipe(name)
export type PipeZero = Expect<Equal<typeof zero, string>>
const six = pipe(
  1,
  (n) => n + 1,
  (n) => `${n}`,
  (s) => s.length,
  (n) => n > 1,
  (b) => (b ? "yes" : "no"),
  (s) => s.length,
)
export type PipeSix = Expect<Equal<typeof six, number>>

const parseAndAdd = flow((raw: string, radix: number) => parseInt(raw, radix), (n) => n + 1, String)
export type FlowSignature = Expect<Equal<typeof parseAndAdd, (raw: string, radix: number) => string>>

const failures = pipe(
  events,
  filter((e): e is JobFailed => e._tag === "JobFailed"),
)
export type FilterNarrows = Expect<Equal<typeof failures, JobFailed[]>>
const plain = pipe(
  [1, 2, 3],
  filter((n) => n > 1),
)
export type FilterPlain = Expect<Equal<typeof plain, number[]>>
const lengths = pipe(["a", "bb"], map((s) => s.length), take(1))
export type MapTake = Expect<Equal<typeof lengths, number[]>>
export type SummarizeResult = Expect<Equal<ReturnType<typeof summarize>, string[]>>

export function misuse() {
  // @ts-expect-error: the next step expects a string, not a number
  pipe(1, (s: string) => s)
  // @ts-expect-error: the second step expects a string, the first returns a number
  pipe(1, (n) => n + 1, (s: string) => s)
  // @ts-expect-error: map's callback gets a number, which has no toUpperCase
  pipe([1, 2], map((n) => n.toUpperCase()))
  // @ts-expect-error: flow's second step expects a string
  flow((n: number) => n, (s: string) => s)
  // @ts-expect-error: after filter narrows to JobFailed there is no worker
  pipe(events, filter((e): e is JobFailed => e._tag === "JobFailed"), map((e) => e.worker))
}

test("pipe passes the value through each step in order", () => {
  expect(pipe(1, (n) => n + 1, String)).toBe("2")
  expect(pipe("x")).toBe("x")
  expect(pipe(2, (n) => n * 3, (n) => n - 1)).toBe(5)
  expect(six).toBe(2)
})

test("flow returns a function and the first step may take several arguments", () => {
  expect(parseAndAdd("ff", 16)).toBe("256")
  expect(flow((n: number) => n + 1)(1)).toBe(2)
})

test("map, filter and take are data-last", () => {
  expect(map((n: number) => n * 2)([1, 2, 3])).toEqual([2, 4, 6])
  expect(filter((n: number) => n % 2 === 1)([1, 2, 3])).toEqual([1, 3])
  expect(take(2)(["a", "b", "c"])).toEqual(["a", "b"])
  expect(take(5)(["a"])).toEqual(["a"])
  expect(take(0)(["a"])).toEqual([])
})

test("take does not change the input array", () => {
  const xs = [1, 2, 3]
  take(1)(xs)
  expect(xs).toEqual([1, 2, 3])
})

test("summarize keeps only failures, formats them, takes three", () => {
  const input: JobEvent[] = [
    { _tag: "JobStarted", jobId: "j1", worker: "w" },
    { _tag: "JobFailed", jobId: "j1", reason: "timeout" },
    { _tag: "JobSucceeded", jobId: "j2" },
    { _tag: "JobFailed", jobId: "j3", reason: "bad input" },
    { _tag: "JobFailed", jobId: "j4", reason: "oom" },
    { _tag: "JobFailed", jobId: "j5", reason: "late" },
  ]
  expect(summarize(input)).toEqual(["j1: timeout", "j3: bad input", "j4: oom"])
  expect(summarize([])).toEqual([])
})
