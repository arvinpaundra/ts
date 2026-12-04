import fc from "fast-check"
import { expect } from "bun:test"
import type { Backoff } from "./schedule.ts"
import type { Codec, Job } from "./codec.ts"

const delayInputs = fc
  .record({
    attempt: fc.integer({ min: 0, max: 300 }),
    baseMs: fc.integer({ min: 1, max: 1000 }),
    extra: fc.integer({ min: 0, max: 100_000 }),
  })
  .map(({ attempt, baseMs, extra }) => ({ attempt, baseMs, capMs: baseMs + extra }))

export function checkBackoff(impl: Backoff): void {
  fc.assert(
    fc.property(delayInputs, ({ attempt, baseMs, capMs }) => {
      const delay = impl(attempt, baseMs, capMs)
      expect(delay).toBeGreaterThanOrEqual(0)
      expect(delay).toBeLessThanOrEqual(capMs)
      expect(impl(attempt + 1, baseMs, capMs)).toBeGreaterThanOrEqual(delay)
      expect(impl(attempt + 1, baseMs, capMs)).toBe(Math.min(capMs, delay * 2))
    }),
    { numRuns: 500 },
  )
  fc.assert(
    fc.property(delayInputs, ({ baseMs, capMs }) => {
      expect(impl(0, baseMs, capMs)).toBe(Math.min(baseMs, capMs))
    }),
  )
}

const jobs: fc.Arbitrary<Job> = fc.record({
  id: fc.string(),
  kind: fc.constantFrom("email", "sms", "push"),
  payload: fc.string(),
  attempt: fc.nat(),
})

export function checkRoundTrip(codec: Codec): void {
  fc.assert(
    fc.property(jobs, (job) => {
      expect(codec.decode(codec.encode(job))).toEqual(job)
    }),
    { numRuns: 1000 },
  )
}
