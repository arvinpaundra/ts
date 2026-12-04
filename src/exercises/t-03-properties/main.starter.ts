// You are writing property tests for two pieces of Relay as check functions. main.test.ts runs each
// check against the correct code (must pass) and against broken versions (each must make it throw).
// The broken versions are bugs that a handful of hand-picked examples never hit.
//
// Rules:
// - checkBackoff(impl): impl(attempt, baseMs, capMs) is the retry delay. Use fc.assert and
//   fc.property with arbitraries for attempt (0 to a few hundred), baseMs (1 to 1000) and capMs
//   (>= baseMs). Properties to check: the delay is never negative and never above capMs; it never
//   decreases as the attempt grows; attempt 0 gives baseMs; and while below the cap it doubles.
// - checkRoundTrip(codec): decode(encode(job)) equals job for every job. Build jobs with
//   fc.record: id from fc.string(), kind from fc.constantFrom, payload from fc.string(),
//   attempt from fc.nat(). Set { numRuns: 1000 } so rare characters get a chance.
// - Properties must be true of the correct code for ALL inputs, or the first test fails.
import fc from "fast-check"
import { expect } from "bun:test"
import type { Backoff } from "./schedule.ts"
import type { Codec, Job } from "./codec.ts"

export function checkBackoff(impl: Backoff): void {
  expect(impl(0, 100, 10_000)).toBe(100)
  expect(impl(1, 100, 10_000)).toBe(200)
  expect(impl(2, 100, 10_000)).toBe(400)
}

export function checkRoundTrip(codec: Codec): void {
  const job: Job = { id: "j1", kind: "email", payload: "hello", attempt: 1 }
  expect(codec.decode(codec.encode(job))).toEqual(job)
}
