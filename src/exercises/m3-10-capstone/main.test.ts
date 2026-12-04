import { expect, test } from "bun:test"
import {
  createClient,
  ExhaustedError,
  TimeoutError,
  type ClientError,
  type ClientEvents,
  type Result,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

interface Notification {
  readonly to: string
  readonly text: string
}
interface Receipt {
  readonly id: string
}

const fakeSleep = () => {
  const delays: number[] = []
  return { delays, sleep: (ms: number) => (delays.push(ms), Promise.resolve()) }
}

const flakySend = (failures: number) => {
  let calls = 0
  return {
    calls: () => calls,
    send: async (req: Notification): Promise<Receipt> => {
      calls++
      if (calls <= failures) throw new Error(`upstream ${calls}`)
      return { id: `r-${req.to}` }
    },
  }
}

const make = (failures: number, attempts = 3) => {
  const s = flakySend(failures)
  const { delays, sleep } = fakeSleep()
  const client = createClient({ send: s.send, timeoutMs: 50, attempts, baseDelayMs: 100, sleep })
  return { client, delays, calls: s.calls }
}

const typed = make(0).client
const req: Notification = { to: "ops", text: "hi" }
export type Tags = Expect<Equal<ClientError["_tag"], "TimeoutError" | "ExhaustedError">>
export function typeChecks() {
  const called = typed.call(req)
  type CallResult = Expect<Equal<typeof called, Promise<Result<Receipt, ClientError>>>>
  const result: CallResult = true
  typed.on("retry", (p) => {
    type Payload = Expect<Equal<typeof p, ClientEvents["retry"]>>
    const check: Payload = true
    return check
  })
  typed.on("gaveUp", (p) => {
    type Attempts = Expect<Equal<typeof p.attempts, number>>
    const check: Attempts = true
    return check
  })
  return result
}
export function misuse() {
  // @ts-expect-error: "oops" is not an event name
  typed.on("oops", () => {})
  // @ts-expect-error: the request must be a Notification
  typed.call({ to: "ops" })
  // @ts-expect-error: the payload of "attempt" has no `delayMs`
  typed.on("attempt", (p) => p.delayMs)
}

test("success on the first try", async () => {
  const { client, delays, calls } = make(0)
  const result = await client.call({ to: "ops", text: "hi" })
  expect(result).toEqual({ ok: true, value: { id: "r-ops" } })
  expect(calls()).toBe(1)
  expect(delays).toEqual([])
})

test("success after two failures backs off 100 then 200", async () => {
  const { client, delays, calls } = make(2)
  const seen: string[] = []
  client.on("attempt", (p) => seen.push(`attempt ${p.attempt}`))
  client.on("retry", (p) => seen.push(`retry ${p.attempt} ${p.delayMs} ${p.error}`))
  client.on("gaveUp", () => seen.push("gaveUp"))
  const result = await client.call({ to: "ops", text: "hi" })
  expect(result).toEqual({ ok: true, value: { id: "r-ops" } })
  expect(calls()).toBe(3)
  expect(delays).toEqual([100, 200])
  expect(seen).toEqual([
    "attempt 1",
    "retry 1 100 upstream 1",
    "attempt 2",
    "retry 2 200 upstream 2",
    "attempt 3",
  ])
})

test("exhausted attempts return ExhaustedError with the last cause", async () => {
  const { client, delays, calls } = make(10)
  const seen: string[] = []
  client.on("gaveUp", (p) => seen.push(`gaveUp ${p.attempts}`))
  const result = await client.call({ to: "ops", text: "hi" })
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error instanceof ExhaustedError).toBe(true)
    expect(result.error._tag).toBe("ExhaustedError")
    if (result.error instanceof ExhaustedError) {
      expect(result.error.attempts).toBe(3)
      expect(result.error.cause instanceof Error && result.error.cause.message).toBe("upstream 3")
    }
  }
  expect(calls()).toBe(3)
  expect(delays).toEqual([100, 200])
  expect(seen).toEqual(["gaveUp 3"])
})

test("a single attempt never sleeps", async () => {
  const { client, delays } = make(10, 1)
  const result = await client.call({ to: "ops", text: "hi" })
  expect(result.ok).toBe(false)
  expect(delays).toEqual([])
})

test("a timeout counts as a failed attempt", async () => {
  const { delays, sleep } = fakeSleep()
  let calls = 0
  const client = createClient({
    send: (_req: string): Promise<number> => {
      calls++
      return new Promise<number>(() => {})
    },
    timeoutMs: 20,
    attempts: 2,
    baseDelayMs: 10,
    sleep,
  })
  const seen: string[] = []
  client.on("retry", (p) => seen.push(p.error))
  const result = await client.call("x")
  expect(calls).toBe(2)
  expect(delays).toEqual([10])
  expect(seen).toEqual(["timed out after 20ms"])
  expect(result.ok).toBe(false)
  if (!result.ok && result.error instanceof ExhaustedError) {
    expect(result.error.cause instanceof TimeoutError).toBe(true)
  } else {
    expect(true).toBe(false)
  }
})

test("call never rejects, even when send throws a non-Error", async () => {
  const { sleep } = fakeSleep()
  const client = createClient({
    send: (_req: string): Promise<number> => Promise.reject("nope"),
    timeoutMs: 20,
    attempts: 2,
    baseDelayMs: 1,
    sleep,
  })
  const seen: string[] = []
  client.on("retry", (p) => seen.push(p.error))
  const result = await client.call("x")
  expect(result.ok).toBe(false)
  expect(seen).toEqual(["nope"])
})

test("unsubscribe stops a listener", async () => {
  const { client } = make(0)
  let count = 0
  const off = client.on("attempt", () => count++)
  await client.call({ to: "a", text: "1" })
  off()
  await client.call({ to: "b", text: "2" })
  expect(count).toBe(1)
})
