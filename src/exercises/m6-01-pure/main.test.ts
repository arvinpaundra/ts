import { expect, test } from "bun:test"
import { planRetry, runRetry, type Job, type RetryDecision, type ShellDeps } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type DecisionTags = Expect<Equal<RetryDecision["_tag"], "GiveUp" | "RetryAt">>

const job = (attempt: number): Job => ({ id: "j1", kind: "email", payload: "{}", attempt })

test("planRetry computes the next attempt without a clock or dice", () => {
  const d = planRetry(job(1), 1000, 0.5)
  expect(d).toEqual({ _tag: "RetryAt", at: 3500, job: job(2) })
})

test("planRetry backs off exponentially", () => {
  const at = (attempt: number) => {
    const d = planRetry(job(attempt), 0, 0)
    return d._tag === "RetryAt" ? d.at : -1
  }
  expect(at(0)).toBe(1000)
  expect(at(2)).toBe(4000)
  expect(at(4)).toBe(16000)
})

test("planRetry gives up at the attempt limit", () => {
  expect(planRetry(job(5), 0, 0)).toEqual({ _tag: "GiveUp", reason: "attempt 5 exceeds limit" })
  expect(planRetry(job(9), 0, 0)).toEqual({ _tag: "GiveUp", reason: "attempt 9 exceeds limit" })
})

test("planRetry returns a copy and leaves its input alone", () => {
  const input = Object.freeze(job(1))
  const d = planRetry(input, 0, 0)
  expect(input.attempt).toBe(1)
  expect(d._tag === "RetryAt").toBe(true)
  if (d._tag === "RetryAt") {
    expect(d.job === input).toBe(false)
    expect(d.job.attempt).toBe(2)
  }
})

function fakeShell(now: number, random: number) {
  const log: string[] = []
  const scheduled: Array<[Job, number]> = []
  const deps: ShellDeps = {
    now: () => now,
    random: () => random,
    log: (m) => void log.push(m),
    schedule: (j, at) => void scheduled.push([j, at]),
  }
  return { deps, log, scheduled }
}

test("runRetry schedules and logs a retry", () => {
  const { deps, log, scheduled } = fakeShell(1000, 0.5)
  runRetry(deps, job(1))
  expect(scheduled).toEqual([[job(2), 3500]])
  expect(log).toEqual(["retry j1 at 3500"])
})

test("runRetry logs a give up and schedules nothing", () => {
  const { deps, log, scheduled } = fakeShell(0, 0)
  runRetry(deps, job(7))
  expect(scheduled).toEqual([])
  expect(log).toEqual(["give up j1: attempt 7 exceeds limit"])
})
