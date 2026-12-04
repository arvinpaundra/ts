import { expect, test } from "bun:test"
import { enqueue, parseJobId, parseMs, receive, sign, verifySignature } from "./main.ts"
import type { Brand, JobId, Ms, Req, Result, WebhookId } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type JobIdIsBrand = Expect<Equal<JobId, Brand<string, "JobId">>>
export type IdsDiffer = Expect<Equal<Equal<JobId, WebhookId>, false>>
export type MsIsNotNumber = Expect<Equal<Equal<Ms, number>, false>>
export type ParseJobIdResult = Expect<Equal<ReturnType<typeof parseJobId>, Result<JobId, string>>>
export type ParseMsResult = Expect<Equal<ReturnType<typeof parseMs>, Result<Ms, string>>>
export type ReceiveResult = Expect<Equal<ReturnType<typeof receive>, Req<"unverified">>>
export type VerifyResult = Expect<Equal<ReturnType<typeof verifySignature>, Result<Req<"verified">, string>>>
export type StatesDiffer = Expect<Equal<Equal<Req<"verified">, Req<"unverified">>, false>>

export function typeChecks(job: JobId, hook: WebhookId, delay: Ms, raw: string, unverified: Req<"unverified">, verified: Req<"verified">) {
  const asString: string = job
  const asNumber: number = delay
  // @ts-expect-error: a plain string is not a JobId
  const a: JobId = raw
  // @ts-expect-error: a WebhookId is not a JobId
  const b: JobId = hook
  // @ts-expect-error: a plain number is not an Ms
  const c: Ms = 250
  // @ts-expect-error: unverified requests cannot be verified twice or enqueued
  enqueue(unverified, job, delay)
  // @ts-expect-error: a verified request cannot be passed to verifySignature again
  verifySignature(verified, "s")
  // @ts-expect-error: ids and durations are not interchangeable
  enqueue(verified, hook, delay)
  // @ts-expect-error: a raw number is not an Ms
  enqueue(verified, job, 250)
  enqueue(verified, job, delay)
  return [asString, asNumber, a, b, c]
}

const show = (r: Result<unknown, string>) => (r.ok ? r.value : r.error)

test("parseJobId accepts a well-formed id", () => {
  expect(show(parseJobId("job_a1b2"))).toBe("job_a1b2")
})

test("parseJobId rejects other shapes", () => {
  expect(show(parseJobId("JOB_1"))).toBe("invalid job id: JOB_1")
  expect(show(parseJobId("hook_1"))).toBe("invalid job id: hook_1")
})

test("parseMs accepts non-negative integers", () => {
  expect(show(parseMs(0))).toBe(0)
  expect(show(parseMs(250))).toBe(250)
})

test("parseMs rejects negatives and fractions", () => {
  expect(show(parseMs(-1))).toBe("invalid duration: -1")
  expect(show(parseMs(1.5))).toBe("invalid duration: 1.5")
})

test("verifySignature accepts a matching signature", () => {
  const r = verifySignature(receive("hello", sign("hello", "s3cret")), "s3cret")
  expect(r.ok).toBe(true)
})

test("verifySignature rejects a wrong signature", () => {
  expect(show(verifySignature(receive("hello", "nope"), "s3cret"))).toBe("bad signature")
})

test("enqueue builds the job from a verified request", () => {
  const id = parseJobId("job_1")
  const delay = parseMs(500)
  const req = verifySignature(receive("hi", sign("hi", "k")), "k")
  if (!id.ok || !delay.ok || !req.ok) throw new Error("setup failed")
  const job = enqueue(req.value, id.value, delay.value)
  expect(String(job.id)).toBe("job_1")
  expect(job.body).toBe("hi")
  expect(job.delayMs).toBe(500)
})
