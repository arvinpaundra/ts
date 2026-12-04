import { expect, test } from "bun:test"
import { Channel } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type Item = Channel<number> extends AsyncIterable<infer U> ? U : never
export type IteratesT = Expect<Equal<Item, number>>
export const notRun = (ch: Channel<number>) => {
  // @ts-expect-error: a Channel<number> only accepts numbers
  void ch.send("x")
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function guard<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("hung: promise never settled")), 100)
  })
  return Promise.race([p, hung]).finally(() => clearTimeout(timer))
}

function track<T>(p: Promise<T>) {
  const state = { settled: false, error: undefined as unknown }
  p.then(
    () => void (state.settled = true),
    (e: unknown) => void ((state.settled = true), (state.error = e)),
  )
  return state
}

test("capacity must be at least 1", () => {
  expect(() => new Channel<number>(0)).toThrow("capacity must be at least 1")
})
test("send is accepted until the buffer is full, then waits", async () => {
  const ch = new Channel<number>(2)
  const a = track(ch.send(1))
  const b = track(ch.send(2))
  const c = track(ch.send(3))
  await flush()
  expect([a.settled, b.settled, c.settled]).toEqual([true, true, false])
})
test("receive makes room and keeps the order", async () => {
  const ch = new Channel<number>(2)
  void ch.send(1)
  void ch.send(2)
  const c = track(ch.send(3))
  await flush()
  expect(await guard(ch.receive())).toEqual({ done: false, value: 1 })
  await flush()
  expect(c.settled).toBe(true)
  expect(await guard(ch.receive())).toEqual({ done: false, value: 2 })
  expect(await guard(ch.receive())).toEqual({ done: false, value: 3 })
})
test("receive waits when the channel is empty", async () => {
  const ch = new Channel<string>(1)
  const r = ch.receive()
  const state = track(r)
  await flush()
  expect(state.settled).toBe(false)
  await ch.send("job-1")
  expect(await guard(r)).toEqual({ done: false, value: "job-1" })
})
test("close still delivers buffered values, then reports done", async () => {
  const ch = new Channel<number>(3)
  void ch.send(1)
  void ch.send(2)
  ch.close()
  ch.close()
  expect(await guard(ch.receive())).toEqual({ done: false, value: 1 })
  expect(await guard(ch.receive())).toEqual({ done: false, value: 2 })
  expect(await guard(ch.receive())).toEqual({ done: true })
})
test("close ends a waiting receiver", async () => {
  const ch = new Channel<number>(1)
  const r = ch.receive()
  ch.close()
  expect(await guard(r)).toEqual({ done: true })
})
test("send after close, and a sender blocked by close, are rejected", async () => {
  const ch = new Channel<number>(1)
  void ch.send(1)
  const blocked = track(ch.send(2))
  ch.close()
  await flush()
  expect(blocked.settled).toBe(true)
  expect(blocked.error instanceof Error && blocked.error.message).toBe("channel closed")
  const late = track(ch.send(3))
  await flush()
  expect(late.error instanceof Error && late.error.message).toBe("channel closed")
})
test("for await reads every value until close", async () => {
  const ch = new Channel<number>(2)
  const seen: number[] = []
  const consumer = (async () => {
    for await (const n of ch) seen.push(n)
  })()
  for (const n of [1, 2, 3, 4, 5]) await guard(ch.send(n))
  ch.close()
  await guard(consumer)
  expect(seen).toEqual([1, 2, 3, 4, 5])
})
test("a slow consumer pauses the producer", async () => {
  const ch = new Channel<number>(2)
  const log: string[] = []
  const producer = (async () => {
    for (let i = 0; i < 5; i++) {
      await ch.send(i)
      log.push(`sent ${i}`)
    }
    ch.close()
  })()
  await flush()
  expect(log).toEqual(["sent 0", "sent 1"])
  await guard(ch.receive())
  await flush()
  expect(log).toEqual(["sent 0", "sent 1", "sent 2"])
  await guard(ch.receive())
  await guard(ch.receive())
  await guard(ch.receive())
  await guard(ch.receive())
  await guard(producer)
  expect(log.length).toBe(5)
})
