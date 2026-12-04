import { expect, test } from "bun:test"
import { dataOnly, dispatch } from "./main.ts"
import type { Complete, DataOnly, Handlers, Mutable, RelayEvent } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type Queued = { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
type Failed = { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }

export type HandlerKeys = Expect<Equal<keyof Handlers, RelayEvent["_tag"]>>
export type QueuedHandler = Expect<Equal<Handlers["JobQueued"], (event: Queued) => void>>
export type FailedHandler = Expect<Equal<Handlers["JobFailed"], (event: Failed) => void>>

type Settings = { readonly host: string; readonly port?: number }
export type MutableType = Expect<Equal<Mutable<Settings>, { host: string; port?: number }>>
export type CompleteType = Expect<Equal<Complete<Settings>, { readonly host: string; readonly port: number }>>

type Job = { id: string; retries: number; run(): void; onDone: (ok: boolean) => void }
export type DataOnlyType = Expect<Equal<DataOnly<Job>, { id: string; retries: number }>>
export type DataOnlyEvent = Expect<Equal<DataOnly<Failed>, Failed>>

function logTo(lines: string[]): Handlers {
  return {
    WebhookReceived: (event) => void lines.push(`hook ${event.source}`),
    JobQueued: (event) => void lines.push(`queued ${event.jobId} #${event.attempt}`),
    JobFailed: (event) => void lines.push(`failed ${event.jobId}: ${event.reason}`),
    JobSucceeded: (event) => void lines.push(`done ${event.jobId}`),
  }
}

export function typeChecks(handlers: Handlers, settings: Settings) {
  // @ts-expect-error: the JobSucceeded handler is missing
  const missing: Handlers = {
    WebhookReceived: () => {},
    JobQueued: () => {},
    JobFailed: () => {},
  }
  const unknownTag: Handlers = {
    WebhookReceived: () => {},
    JobQueued: () => {},
    JobFailed: () => {},
    JobSucceeded: () => {},
    // @ts-expect-error: "JobRetried" is not an event tag
    JobRetried: () => {},
  }
  const wrongEvent: Handlers = {
    WebhookReceived: () => {},
    // @ts-expect-error: a JobQueued handler has no 'reason'
    JobQueued: (event) => event.reason,
    JobFailed: () => {},
    JobSucceeded: () => {},
  }
  // @ts-expect-error: 'host' is readonly
  settings.host = "0.0.0.0"
  const copy: Mutable<Settings> = { host: "localhost" }
  copy.host = "0.0.0.0"
  // @ts-expect-error: 'port' is required in Complete<Settings>
  const full: Complete<Settings> = { host: "localhost" }
  // @ts-expect-error: JobSucceeded events have no 'reason'
  dispatch(handlers, { _tag: "JobSucceeded", jobId: "j1", reason: "x" })
  return [missing, unknownTag, wrongEvent, full]
}

test("dispatch calls the handler for the event's tag", () => {
  const lines: string[] = []
  dispatch(logTo(lines), { _tag: "JobFailed", jobId: "j1", reason: "timeout" })
  expect(lines).toEqual(["failed j1: timeout"])
})
test("dispatch calls only one handler", () => {
  const lines: string[] = []
  const handlers = logTo(lines)
  dispatch(handlers, { _tag: "JobQueued", jobId: "j2", attempt: 3 })
  dispatch(handlers, { _tag: "JobSucceeded", jobId: "j2" })
  expect(lines).toEqual(["queued j2 #3", "done j2"])
})
test("dataOnly drops functions", () => {
  const job = { id: "j1", retries: 2, run() {}, onDone: () => {} }
  expect(dataOnly(job)).toEqual({ id: "j1", retries: 2 })
})
test("dataOnly keeps falsy data", () => expect(dataOnly({ n: 0, s: "", b: false })).toEqual({ n: 0, s: "", b: false }))
