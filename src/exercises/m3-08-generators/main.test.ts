import { expect, test } from "bun:test"
import { chunk, collect, paginate, take, type Page } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "failed" | "succeeded"
  readonly queuedAt: number
}

const fetchJobs = (_cursor: string | null): Promise<{ items: readonly Job[]; next: string | null }> =>
  Promise.resolve({ items: [], next: null })

export type TakeType = Expect<Equal<ReturnType<typeof take<number>>, Generator<number, void, unknown>>>
export type ChunkType = Expect<Equal<ReturnType<typeof chunk<number>>, Generator<number[], void, unknown>>>
export type TakeInfers = Expect<Equal<ReturnType<typeof take<string>>, Generator<string, void, unknown>>>
export type PaginateType = Expect<Equal<ReturnType<typeof paginate<Job>>, AsyncGenerator<Job, void, unknown>>>
export type CollectType = Expect<Equal<Awaited<ReturnType<typeof collect<Job>>>, Job[]>>
const chunked = chunk([1, 2, 3], 2)
export type ChunkInfers = Expect<Equal<typeof chunked, Generator<number[], void, unknown>>>
const paged = paginate(fetchJobs)
export type PaginateInfers = Expect<Equal<typeof paged, AsyncGenerator<Job, void, unknown>>>
export function misuse() {
  // @ts-expect-error: a number is not iterable
  take(5, 2)
  // @ts-expect-error: a plain array is not an async iterable
  collect([1, 2, 3])
}

function* naturals(log: number[] = []): Generator<number, void, unknown> {
  for (let i = 1; ; i++) {
    if (i > 1000) throw new Error("read too far")
    log.push(i)
    yield i
  }
}

test("take stops an infinite generator", () => {
  expect([...take(naturals(), 3)]).toEqual([1, 2, 3])
})
test("take does not read one item too many", () => {
  const log: number[] = []
  expect([...take(naturals(log), 2)]).toEqual([1, 2])
  expect(log).toEqual([1, 2])
})
test("take of fewer items than n", () => {
  expect([...take(new Set(["a", "b"]), 5)]).toEqual(["a", "b"])
})
test("take 0 reads nothing", () => {
  const log: number[] = []
  expect([...take(naturals(log), 0)]).toEqual([])
  expect(log).toEqual([])
})
test("chunk splits and keeps a shorter last chunk", () => {
  expect([...chunk([1, 2, 3, 4, 5], 2)]).toEqual([[1, 2], [3, 4], [5]])
})
test("chunk of an exact multiple", () => {
  expect([...chunk([1, 2, 3, 4], 2)]).toEqual([[1, 2], [3, 4]])
})
test("chunk of nothing yields nothing", () => {
  expect([...chunk([], 3)]).toEqual([])
})
test("chunk is lazy over an infinite source", () => {
  expect([...take(chunk(naturals(), 2), 2)]).toEqual([[1, 2], [3, 4]])
})
test("chunk rejects a size below 1", () => {
  expect(() => [...chunk([1], 0)]).toThrow("chunk size must be at least 1")
})

const pages: Record<string, Page<string>> = {
  start: { items: ["a", "b"], next: "p2" },
  p2: { items: ["c"], next: "p3" },
  p3: { items: ["d", "e"], next: null },
}
const fakeFetch = () => {
  const calls: (string | null)[] = []
  return {
    calls,
    fetchPage: async (cursor: string | null): Promise<Page<string>> => {
      calls.push(cursor)
      return pages[cursor ?? "start"] ?? { items: [], next: null }
    },
  }
}

test("paginate yields every item across pages", async () => {
  const f = fakeFetch()
  expect(await collect(paginate(f.fetchPage))).toEqual(["a", "b", "c", "d", "e"])
  expect(f.calls).toEqual([null, "p2", "p3"])
})
test("paginate fetches nothing until asked", async () => {
  const f = fakeFetch()
  const gen = paginate(f.fetchPage)
  expect(f.calls).toEqual([])
  await gen.next()
  expect(f.calls).toEqual([null])
})
test("paginate does not fetch page 2 before page 1 is consumed", async () => {
  const f = fakeFetch()
  const gen = paginate(f.fetchPage)
  await gen.next()
  await gen.next()
  expect(f.calls).toEqual([null])
  await gen.next()
  expect(f.calls).toEqual([null, "p2"])
})
test("collect with a limit stops early and fetches no more pages", async () => {
  const f = fakeFetch()
  expect(await collect(paginate(f.fetchPage), 3)).toEqual(["a", "b", "c"])
  expect(f.calls).toEqual([null, "p2"])
})
test("collect with limit 0 is empty", async () => {
  const f = fakeFetch()
  expect(await collect(paginate(f.fetchPage), 0)).toEqual([])
  expect(f.calls).toEqual([])
})
