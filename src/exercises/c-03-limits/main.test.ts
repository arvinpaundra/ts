import { expect, test } from "bun:test"
import { KeyedLimiter, mapLimit, Semaphore } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const mapped = mapLimit([1, 2], 1, async (n) => String(n))
export type MapLimitKeepsR = Expect<Equal<typeof mapped, Promise<string[]>>>
const ran = new KeyedLimiter(1).run("a", async () => 1)
export type RunKeepsT = Expect<Equal<typeof ran, Promise<number>>>

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function guard<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("hung: promise never settled")), 100)
  })
  return Promise.race([p, hung]).finally(() => clearTimeout(timer))
}

function makeGates<T>() {
  const pending: { item: T; resolve: () => void; reject: (e: Error) => void }[] = []
  const started: T[] = []
  let inFlight = 0
  let peak = 0
  const fn = (item: T): Promise<T> => {
    started.push(item)
    inFlight++
    peak = Math.max(peak, inFlight)
    return new Promise<T>((resolve, reject) => {
      pending.push({
        item,
        resolve: () => (inFlight--, resolve(item)),
        reject: (e) => (inFlight--, reject(e)),
      })
    })
  }
  return { fn, pending, started, peak: () => peak }
}

test("Semaphore rejects a limit below 1", () => {
  expect(() => new Semaphore(0)).toThrow("limit must be at least 1")
})
test("Semaphore never lets more than `limit` tasks run, and queues the rest", async () => {
  const sem = new Semaphore(2)
  const g = makeGates<string>()
  const all = ["a", "b", "c", "d"].map((x) => sem.run(() => g.fn(x)))
  await flush()
  expect(g.started).toEqual(["a", "b"])
  expect(sem.inFlight).toBe(2)
  expect(sem.waiting).toBe(2)
  g.pending[0]?.resolve()
  await flush()
  expect(g.started).toEqual(["a", "b", "c"])
  expect(sem.waiting).toBe(1)
  g.pending[1]?.resolve()
  g.pending[2]?.resolve()
  await flush()
  g.pending[3]?.resolve()
  expect(await guard(Promise.all(all))).toEqual(["a", "b", "c", "d"])
  expect(g.peak()).toBe(2)
  expect(sem.inFlight).toBe(0)
})
test("Semaphore serves waiters first come, first served", async () => {
  const sem = new Semaphore(1)
  const order: string[] = []
  const hold = await sem.acquire()
  const waiters = ["x", "y", "z"].map((n) => sem.run(async () => void order.push(n)))
  await flush()
  expect(order).toEqual([])
  hold()
  await guard(Promise.all(waiters))
  expect(order).toEqual(["x", "y", "z"])
})
test("Semaphore frees the slot when a task throws, and release is idempotent", async () => {
  const sem = new Semaphore(1)
  let caught: unknown
  try {
    await sem.run(() => Promise.reject(new Error("boom")))
  } catch (e) {
    caught = e
  }
  expect(caught instanceof Error && caught.message).toBe("boom")
  expect(sem.inFlight).toBe(0)
  const release = await guard(sem.acquire())
  release()
  release()
  expect(sem.inFlight).toBe(0)
  const a = await guard(sem.acquire())
  expect(sem.inFlight).toBe(1)
  a()
})

test("mapLimit keeps at most `limit` calls in flight and uses all of them", async () => {
  const g = makeGates<number>()
  const result = mapLimit([0, 1, 2, 3, 4], 2, g.fn)
  await flush()
  expect(g.started).toEqual([0, 1])
  g.pending[0]?.resolve()
  await flush()
  expect(g.started).toEqual([0, 1, 2])
  for (let i = 0; i < 5; i++) {
    g.pending[i]?.resolve()
    await flush()
  }
  expect(await guard(result)).toEqual([0, 1, 2, 3, 4])
  expect(g.peak()).toBe(2)
})
test("mapLimit returns results in input order even when calls finish backwards", async () => {
  const g = makeGates<string>()
  const result = mapLimit(["a", "b", "c"], 3, g.fn)
  await flush()
  g.pending[2]?.resolve()
  g.pending[0]?.resolve()
  g.pending[1]?.resolve()
  expect(await guard(result)).toEqual(["a", "b", "c"])
})
test("mapLimit passes the index and handles an empty list", async () => {
  expect(await guard(mapLimit(["x", "y"], 5, async (s, i) => `${s}${i}`))).toEqual(["x0", "y1"])
  expect(await guard(mapLimit([], 3, async () => 1))).toEqual([])
})
test("mapLimit rejects and starts nothing new after a failure", async () => {
  const g = makeGates<number>()
  const result = mapLimit([0, 1, 2, 3], 1, g.fn)
  const outcome = result.then(
    () => "resolved",
    (e: unknown) => (e instanceof Error ? e.message : "other"),
  )
  await flush()
  g.pending[0]?.resolve()
  await flush()
  g.pending[1]?.reject(new Error("item 1 failed"))
  await flush()
  expect(await guard(outcome)).toBe("item 1 failed")
  expect(g.started).toEqual([0, 1])
})
test("mapLimit rejects an invalid limit", async () => {
  const outcome = mapLimit([1], 0, async (n) => n).then(
    () => "resolved",
    (e: unknown) => (e instanceof Error ? e.message : "other"),
  )
  expect(await guard(outcome)).toBe("limit must be at least 1")
})

test("KeyedLimiter limits each key separately", async () => {
  const limiter = new KeyedLimiter(1)
  const g = makeGates<string>()
  const runs = ["a1", "a2", "b1"].map((id) => limiter.run(id.slice(0, 1), () => g.fn(id)))
  await flush()
  expect(g.started).toEqual(["a1", "b1"])
  g.pending[0]?.resolve()
  await flush()
  expect(g.started).toEqual(["a1", "b1", "a2"])
  g.pending[1]?.resolve()
  g.pending[2]?.resolve()
  expect(await guard(Promise.all(runs))).toEqual(["a1", "a2", "b1"])
})
