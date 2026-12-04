import { expect, test } from "bun:test"
import {
  createJob,
  normalize,
  toMillis,
  withFallback,
  type Draft,
  type JobDefinition,
  type QueuedJob,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export function typeChecks(job: QueuedJob, other: QueuedJob, draft: Draft, input: string | number) {
  const email = createJob(
    (raw) => ({ to: String(raw), retries: 3 }),
    (payload) => payload.to.length + payload.retries,
  )
  type EmailJob = Expect<Equal<typeof email, JobDefinition<{ to: string; retries: number }, number>>>
  const emailCheck: EmailJob = true

  const picked = withFallback(job, other)
  type Picked = Expect<Equal<typeof picked, QueuedJob>>
  const pickedCheck: Picked = true
  // @ts-expect-error: a Draft is not a QueuedJob, and T must not widen to Draft
  withFallback(job, draft)

  const one = normalize("a")
  const many = normalize(["a", "b"])
  type One = Expect<Equal<typeof one, string[]>>
  type Many = Expect<Equal<typeof many, string[]>>
  const oneCheck: One = true
  const manyCheck: Many = true

  const ms = toMillis(input)
  type Ms = Expect<Equal<typeof ms, number>>
  const msCheck: Ms = true

  return [emailCheck, pickedCheck, oneCheck, manyCheck, msCheck]
}

test("createJob parses then handles", () => {
  const job = createJob(
    (raw) => ({ to: String(raw) }),
    (payload) => payload.to.toUpperCase(),
  )
  expect(job.parse(42)).toEqual({ to: "42" })
  expect(job.run("relay")).toBe("RELAY")
})

test("withFallback prefers the primary", () => {
  const job: QueuedJob = { id: "j1", name: "email" }
  const other: QueuedJob = { id: "j2", name: "sms" }
  expect(withFallback(job, other)).toBe(job)
  const missing = (primary: QueuedJob | undefined) => withFallback(primary, other)
  expect(missing(undefined)).toBe(other)
  expect(missing(job)).toBe(job)
})

test("normalize wraps singles and keeps arrays", () => {
  expect(normalize("a")).toEqual(["a"])
  expect(normalize(["a", "b"])).toEqual(["a", "b"])
  expect(normalize(1)).toEqual([1])
})

test("toMillis parses strings and numbers", () => {
  expect(toMillis("5s")).toBe(5000)
  expect(toMillis("250")).toBe(250)
  expect(toMillis(40)).toBe(40)
})
