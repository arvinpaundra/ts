import { expect, test } from "bun:test"
import { both, deliverAll, firstHealthy, NoHealthyMirror, orTimeout, type Mirror, type Outcome, type Target } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const pair = both(
  () => Promise.resolve(1),
  () => Promise.resolve("a"),
)
export type BothIsATuple = Expect<Equal<typeof pair, Promise<readonly [number, string]>>>
const timed = orTimeout(Promise.resolve(1), Promise.resolve())
export type OrTimeoutKeepsT = Expect<Equal<typeof timed, Promise<Outcome<number>>>>

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function guard<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("hung: promise never settled")), 100)
  })
  return Promise.race([p, hung]).finally(() => clearTimeout(timer))
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)))
  return { promise, resolve, reject }
}

test("deliverAll reports every outcome and never rejects", async () => {
  const targets: Target[] = [
    { name: "a", send: async () => 200 },
    { name: "b", send: async () => Promise.reject(new Error("503")) },
    { name: "c", send: async () => 204 },
    { name: "d", send: () => Promise.reject("refused") },
  ]
  const report = await guard(deliverAll(targets, "{}"))
  expect(report).toEqual({
    delivered: ["a", "c"],
    failed: [
      { name: "b", reason: "503" },
      { name: "d", reason: "refused" },
    ],
  })
})
test("deliverAll sends to every target before any finishes", async () => {
  const sent: string[] = []
  const gates = [deferred<number>(), deferred<number>(), deferred<number>()]
  const targets = gates.map((g, i): Target => ({ name: `t${i}`, send: () => (sent.push(`t${i}`), g.promise) }))
  const done = deliverAll(targets, "{}")
  expect(sent).toEqual(["t0", "t1", "t2"])
  gates.forEach((g) => g.resolve(200))
  expect((await guard(done)).delivered).toEqual(["t0", "t1", "t2"])
})

test("firstHealthy resolves with the first mirror that answers", async () => {
  const slow = deferred<void>()
  const mirrors: Mirror[] = [
    { name: "m1", ping: () => Promise.reject(new Error("down")) },
    { name: "m2", ping: () => Promise.resolve() },
    { name: "m3", ping: () => slow.promise },
  ]
  expect(await guard(firstHealthy(mirrors))).toBe("m2")
})
test("firstHealthy ignores a mirror that fails after another is healthy", async () => {
  const late = deferred<void>()
  const mirrors: Mirror[] = [
    { name: "m1", ping: () => late.promise },
    { name: "m2", ping: () => Promise.resolve() },
  ]
  const result = firstHealthy(mirrors)
  late.reject(new Error("late failure"))
  expect(await guard(result)).toBe("m2")
})
test("firstHealthy rejects with NoHealthyMirror when all fail", async () => {
  const mirrors: Mirror[] = [
    { name: "m1", ping: () => Promise.reject(new Error("a")) },
    { name: "m2", ping: () => Promise.reject(new Error("b")) },
  ]
  let caught: unknown
  try {
    await guard(firstHealthy(mirrors))
  } catch (e) {
    caught = e
  }
  expect(caught instanceof NoHealthyMirror).toBe(true)
  expect(caught instanceof NoHealthyMirror && caught.message).toBe("no healthy mirror (2 tried)")
  expect(caught instanceof NoHealthyMirror && caught.errors.length).toBe(2)
})
test("firstHealthy with no mirrors rejects", async () => {
  let caught: unknown
  try {
    await guard(firstHealthy([]))
  } catch (e) {
    caught = e
  }
  expect(caught instanceof NoHealthyMirror && caught.message).toBe("no healthy mirror (0 tried)")
})

test("orTimeout returns the value when the task wins", async () => {
  const never = new Promise<void>(() => {})
  expect(await guard(orTimeout(Promise.resolve("job"), never))).toEqual({ ok: true, value: "job" })
})
test("orTimeout gives up when the deadline wins, even if the task hangs", async () => {
  const task = new Promise<string>(() => {})
  const deadline = deferred<void>()
  const result = orTimeout(task, deadline.promise)
  await flush()
  deadline.resolve()
  expect(await guard(result)).toEqual({ ok: false })
})

test("both starts both calls before either resolves", async () => {
  const started: string[] = []
  const a = deferred<number>()
  const b = deferred<string>()
  const result = both(
    () => (started.push("a"), a.promise),
    () => (started.push("b"), b.promise),
  )
  await flush()
  expect(started).toEqual(["a", "b"])
  b.resolve("x")
  a.resolve(1)
  expect(await guard(result)).toEqual([1, "x"])
})
