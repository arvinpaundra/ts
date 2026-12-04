import { expect, test } from "bun:test"
import { backoff, memoize, once, withCount } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const parsePort = (raw: string): number => Number(raw)
const join = (sep: string, ...parts: string[]): string => parts.join(sep)

const oncePort = once(parsePort)
export type OnceKeepsSignature = Expect<Equal<typeof oncePort, (raw: string) => number>>
const onceJoin = once(join)
export type OnceKeepsRest = Expect<Equal<typeof onceJoin, (sep: string, ...parts: string[]) => string>>
const lookup = memoize((id: string) => ({ id, name: id.toUpperCase() }))
export type MemoizeKeepsSignature = Expect<Equal<typeof lookup, (a: string) => { id: string; name: string }>>
const counted = withCount(parsePort)
export type WithCountKeepsFn = Expect<Equal<typeof counted.fn, typeof parsePort>>
export type WithCountCount = Expect<Equal<typeof counted.count, () => number>>
const delay = backoff(100)
export type BackoffCurried = Expect<Equal<typeof delay, (factor: number) => (attempt: number) => number>>

export function misuse() {
  // @ts-expect-error: parsePort takes a string
  oncePort(42)
  // @ts-expect-error: parsePort takes exactly one argument
  oncePort("80", "81")
  // @ts-expect-error: the memoized function takes a string
  lookup(1)
  // @ts-expect-error: the wrapped function takes a string
  counted.fn(1)
  // @ts-expect-error: backoff is curried one argument at a time
  backoff(100, 2)
}

test("once calls f a single time and returns the first result", () => {
  let calls = 0
  const init = once((name: string) => {
    calls += 1
    return `ready:${name}`
  })
  expect(init("a")).toBe("ready:a")
  expect(init("b")).toBe("ready:a")
  expect(calls).toBe(1)
})

test("once caches an undefined result too", () => {
  let calls = 0
  const f = once((): undefined => {
    calls += 1
    return undefined
  })
  f()
  f()
  expect(calls).toBe(1)
})

test("memoize calls f once per key", () => {
  let calls = 0
  const square = memoize((n: number) => {
    calls += 1
    return n * n
  })
  expect(square(4)).toBe(16)
  expect(square(4)).toBe(16)
  expect(square(5)).toBe(25)
  expect(calls).toBe(2)
})

test("memoize uses the key function", () => {
  let calls = 0
  const byId = memoize(
    (job: { id: string; attempt: number }) => {
      calls += 1
      return job.attempt
    },
    (job) => job.id,
  )
  expect(byId({ id: "j1", attempt: 1 })).toBe(1)
  expect(byId({ id: "j1", attempt: 2 })).toBe(1)
  expect(byId({ id: "j2", attempt: 3 })).toBe(3)
  expect(calls).toBe(2)
})

test("memoize caches undefined results", () => {
  let calls = 0
  const f = memoize((n: number): number | undefined => {
    calls += 1
    return n > 0 ? n : undefined
  })
  f(0)
  f(0)
  expect(calls).toBe(1)
})

test("withCount counts calls and forwards arguments", () => {
  const { fn, count } = withCount(join)
  expect(count()).toBe(0)
  expect(fn("-", "a", "b")).toBe("a-b")
  expect(fn(",")).toBe("")
  expect(count()).toBe(2)
})

test("backoff grows by the factor, starting at attempt 0", () => {
  const delayFor = backoff(100)(2)
  expect(delayFor(0)).toBe(100)
  expect(delayFor(1)).toBe(200)
  expect(delayFor(3)).toBe(800)
  expect(backoff(50)(3)(2)).toBe(450)
})
