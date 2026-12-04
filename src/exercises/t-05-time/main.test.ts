import { expect, test } from "bun:test"
import { makeBucket } from "./limiter.ts"
import type { MakeBucket } from "./limiter.ts"
import { retry } from "./retry.ts"
import type { Retry } from "./retry.ts"
import { checkBucket, checkRetry } from "./main.ts"

const noCap: MakeBucket = ({ capacity, refillPerSec, clock }) => {
  let tokens = capacity
  let last = clock.now()
  return {
    tryTake() {
      const now = clock.now()
      tokens += ((now - last) / 1000) * refillPerSec
      last = now
      if (tokens < 1) return false
      tokens -= 1
      return true
    },
  }
}
const dropsPartialTime: MakeBucket = ({ capacity, refillPerSec, clock }) => {
  let tokens = capacity
  let last = clock.now()
  return {
    tryTake() {
      const now = clock.now()
      tokens = Math.min(capacity, tokens + Math.floor(((now - last) / 1000) * refillPerSec))
      last = now
      if (tokens < 1) return false
      tokens -= 1
      return true
    },
  }
}
const startsEmpty: MakeBucket = ({ capacity, refillPerSec, clock }) => makeEmpty(capacity, refillPerSec, clock)
function makeEmpty(capacity: number, refillPerSec: number, clock: { now(): number }) {
  let tokens = 0
  let last = clock.now()
  return {
    tryTake() {
      const now = clock.now()
      tokens = Math.min(capacity, tokens + ((now - last) / 1000) * refillPerSec)
      last = now
      if (tokens < 1) return false
      tokens -= 1
      return true
    },
  }
}
const takesHalfTokens: MakeBucket = ({ capacity, refillPerSec, clock }) => {
  let tokens = capacity
  let last = clock.now()
  return {
    tryTake() {
      const now = clock.now()
      tokens = Math.min(capacity, tokens + ((now - last) / 1000) * refillPerSec)
      last = now
      if (tokens <= 0) return false
      tokens -= 1
      return true
    },
  }
}

const flatDelay: Retry = async (op, { maxAttempts, baseMs, sleep }) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await op(attempt)
    } catch (error) {
      if (attempt >= maxAttempts) throw error
      await sleep(baseMs)
    }
  }
}
const oneTooMany: Retry = (op, options) => retry(op, { ...options, maxAttempts: options.maxAttempts + 1 })
const sleepsAfterLast: Retry = async (op, { maxAttempts, baseMs, sleep }) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await op(attempt)
    } catch (error) {
      await sleep(baseMs * 2 ** (attempt - 1))
      if (attempt >= maxAttempts) throw error
    }
  }
}
const firstError: Retry = async (op, { maxAttempts, baseMs, sleep }) => {
  let first: unknown
  for (let attempt = 1; ; attempt++) {
    try {
      return await op(attempt)
    } catch (error) {
      first ??= error
      if (attempt >= maxAttempts) throw first
      await sleep(baseMs * 2 ** (attempt - 1))
    }
  }
}
const attemptsFromZero: Retry = (op, options) => retry((attempt) => op(attempt - 1), options)

test("the real bucket passes", () => checkBucket(makeBucket))
test("catches a bucket that refills past capacity", () => expect(() => checkBucket(noCap)).toThrow())
test("catches a bucket that drops partial time", () => expect(() => checkBucket(dropsPartialTime)).toThrow())
test("catches a bucket that starts empty", () => expect(() => checkBucket(startsEmpty)).toThrow())
test("catches a bucket that lets half a token through", () => expect(() => checkBucket(takesHalfTokens)).toThrow())

test("the real retry passes", async () => {
  await checkRetry(retry)
})
test("catches a flat delay", async () => {
  await expect(checkRetry(flatDelay)).rejects.toThrow()
})
test("catches one attempt too many", async () => {
  await expect(checkRetry(oneTooMany)).rejects.toThrow()
})
test("catches a sleep after the last attempt", async () => {
  await expect(checkRetry(sleepsAfterLast)).rejects.toThrow()
})
test("catches a retry that rejects with the first error", async () => {
  await expect(checkRetry(firstError)).rejects.toThrow()
})
test("catches attempts that start at 0", async () => {
  await expect(checkRetry(attemptsFromZero)).rejects.toThrow()
})
