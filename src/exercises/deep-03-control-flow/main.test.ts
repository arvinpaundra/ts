import { expect, test } from "bun:test"
import {
  failedAttempts,
  idOf,
  lastFailure,
  present,
  readPayload,
  summarize,
  type RelayEvent,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type PresentReturns = Expect<Equal<ReturnType<typeof present>, RelayEvent[]>>
export type LastFailureReturns = Expect<Equal<ReturnType<typeof lastFailure>, string | undefined>>
export type ReadPayloadReturns = Expect<Equal<ReturnType<typeof readPayload>, { id: string } | undefined>>
export type IdOfReturns = Expect<Equal<ReturnType<typeof idOf>, string>>

const queued: RelayEvent = { kind: "job.queued", id: "j1", payload: { source: "github" } }
const done: RelayEvent = { kind: "job.done", id: "j1", durationMs: 40 }
const failed: RelayEvent = { kind: "job.failed", id: "j2", error: "timeout", attempts: 3 }
const retried: RelayEvent = { kind: "job.failed", id: "j3", error: "boom", attempts: 1 }
const ping: RelayEvent = { kind: "ping" }

test("summarize covers every event", () => {
  expect(summarize(queued)).toBe("j1 queued from github")
  expect(summarize(done)).toBe("j1 done in 40ms")
  expect(summarize(failed)).toBe("j2 failed: timeout after 3")
  expect(summarize(ping)).toBe("ping")
})

test("present drops undefined entries and keeps order", () => {
  expect(present([queued, undefined, ping, undefined])).toEqual([queued, ping])
  expect(present([])).toEqual([])
})

test("lastFailure returns the last error", () => {
  expect(lastFailure([failed, done, retried, ping])).toBe("boom")
  expect(lastFailure([queued, done])).toBe(undefined)
})

test("idOf throws for a ping", () => {
  expect(idOf(done)).toBe("j1")
  expect(() => idOf(ping)).toThrow("ping has no id")
})

test("readPayload accepts only objects with a string id", () => {
  expect(readPayload({ id: "j9", extra: 1 })).toEqual({ id: "j9" })
  expect(readPayload({ id: 9 })).toBe(undefined)
  expect(readPayload(null)).toBe(undefined)
  expect(readPayload("j9")).toBe(undefined)
})

test("failedAttempts reads the failure count", () => {
  expect(failedAttempts(failed)).toBe(3)
  expect(failedAttempts(done)).toBe(0)
})
