import { expect, test } from "bun:test"
import { createQueue } from "./main.ts"
import type { Job, JobKind, JobPayloads } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type Kinds = Expect<Equal<JobKind, "email.send" | "webhook.deliver" | "report.build">>
export type WebhookPayload = Expect<Equal<JobPayloads["webhook.deliver"], { url: string; body: string }>>
export type ReportPayload = Expect<Equal<Job<"report.build">["payload"], { name: string; days: number }>>

export function typeChecks() {
  const q = createQueue()
  q.enqueue("email.send", { to: "ops@example.com", subject: "hi" })
  q.enqueue("webhook.deliver", { url: "https://example.com/hook", body: "{}" })
  q.enqueue("report.build", { name: "weekly", days: 7 })
  // @ts-expect-error: a webhook payload does not fit report.build
  q.enqueue("report.build", { url: "https://example.com", body: "{}" })
  // @ts-expect-error: unknown kinds are rejected
  q.enqueue("sms.send", { to: "1" })
}

test("enqueue then drain returns jobs in order", () => {
  const q = createQueue()
  q.enqueue("email.send", { to: "a@example.com", subject: "one" })
  q.enqueue("report.build", { name: "daily", days: 1 })
  expect(q.size()).toBe(2)
  const jobs = q.drain()
  expect(jobs.map((j) => j.kind).join(",")).toBe("email.send,report.build")
})

test("drain empties the queue", () => {
  const q = createQueue()
  q.enqueue("webhook.deliver", { url: "u", body: "b" })
  q.drain()
  expect(q.size()).toBe(0)
})
