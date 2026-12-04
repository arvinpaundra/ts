import { expect, test } from "bun:test"
import {
  bumpAttempts,
  freeze,
  registerHandlers,
  retryDelay,
  type FrozenJob,
  type Job,
  type RetryOptions,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type FreezeReturns = Expect<Equal<ReturnType<typeof freeze>, FrozenJob>>
export type DelayReturns = Expect<Equal<ReturnType<typeof retryDelay>, number | undefined>>

export function typeChecks(job: Job, frozen: FrozenJob) {
  bumpAttempts(job)
  // @ts-expect-error: a FrozenJob must not be mutable through a Job parameter
  bumpAttempts(frozen)
  // @ts-expect-error: a plain Job is not a FrozenJob
  const asFrozen: FrozenJob = job

  retryDelay({ maxAttempts: 2 }, 0)
  retryDelay({ delayMs: 50 }, 0)
  retryDelay({ maxAttempts: 2, delayMs: 50 }, 0)
  // @ts-expect-error: empty options are not allowed
  retryDelay({}, 0)
  // @ts-expect-error: unknown option
  retryDelay({ retries: 3 }, 0)
  const loose = { delayMs: 10, retries: 3 }
  retryDelay(loose, 0)
  const nothing: RetryOptions = { delayMs: 1 }
  retryDelay(nothing, 0)

  registerHandlers({ "job.queued": (id) => id, "job.done": (id) => id })
  const table = { "job.queued": (id: string) => id, "job.done": (id: string) => id, "job.dne": (id: string) => id }
  // @ts-expect-error: "job.dne" is not a known event, even through a variable
  registerHandlers(table)
  return asFrozen
}

test("freeze returns a frozen copy", () => {
  const job: Job = { id: "j1", status: "queued", attempts: 0 }
  const copy = freeze(job)
  expect(copy).toEqual({ id: "j1", status: "queued", attempts: 0, frozen: true })
  expect(Object.isFrozen(copy)).toBe(true)
  bumpAttempts(job)
  expect(job.attempts).toBe(1)
  expect(copy.attempts).toBe(0)
})

test("retryDelay backs off exponentially", () => {
  expect(retryDelay({ delayMs: 100 }, 0)).toBe(100)
  expect(retryDelay({ delayMs: 100 }, 2)).toBe(400)
  expect(retryDelay({ maxAttempts: 5 }, 3)).toBe(800)
})

test("retryDelay stops at maxAttempts", () => {
  expect(retryDelay({ maxAttempts: 2 }, 2)).toBe(undefined)
  expect(retryDelay({ delayMs: 10 }, 3)).toBe(undefined)
})

test("registerHandlers lists event names sorted", () => {
  const names = registerHandlers({ "job.queued": (id) => id, "job.done": (id) => id })
  expect(names).toEqual(["job.done", "job.queued"])
})
