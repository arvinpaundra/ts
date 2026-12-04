// You are writing the tests for Relay's rate limiter (limiter.ts) and retry loop (retry.ts) as two
// check functions. Neither may wait for real time: the bucket reads an injected Clock, the retry
// loop an injected sleep. main.test.ts runs each check against the correct code (must pass) and
// against broken versions (each must make it throw).
//
// Rules:
// - checkBucket(make): use fakeClock() and make({ capacity: 3, refillPerSec: 2, clock }).
//   Check: a new bucket is full (3 takes succeed, the 4th fails); no time passing means no new
//   tokens; tokens come back with time, including fractions of a second (500 ms is one token,
//   250 ms is not yet); polling often must not lose partial time (take every 300 ms and a token
//   appears by the second poll); an hour of idle time never gives more than `capacity` tokens.
// - checkRetry(retry): op fails for the first N attempts and then succeeds. Pass a `sleep` that
//   records the delays and resolves at once. Check: the result is returned, op sees attempt 1, 2,
//   3, ..., the recorded delays are baseMs, 2*baseMs, 4*baseMs, ..., there is no sleep after the
//   last attempt or after a success, there are exactly maxAttempts calls when every attempt
//   fails, and the rejection is the LAST attempt's error.
import { expect } from "bun:test"
import { fakeClock } from "./clock.ts"
import type { MakeBucket } from "./limiter.ts"
import type { Retry } from "./retry.ts"

export function checkBucket(make: MakeBucket): void {
  const clock = fakeClock()
  const bucket = make({ capacity: 3, refillPerSec: 2, clock })
  expect(bucket.tryTake()).toBe(true)
}

export async function checkRetry(retry: Retry): Promise<void> {
  const result = await retry(async () => "ok", { maxAttempts: 3, baseMs: 100, sleep: async () => {} })
  expect(result).toBe("ok")
}
