// A webhook arrives at Relay as text. receive() is the whole endpoint: parse it, look the job up, apply
// the event, and answer with a status and a JSON body. The pieces below are done. Add the two job errors,
// the exhaustive statusOf, and receive. (The starter always answers 200 with {}.)
//
// Rules:
// - UnknownJob(jobId) with message "unknown job: <jobId>", and InvalidTransition(jobId, reason) whose
//   message is the reason. Both extend Error and carry a readonly `_tag` equal to their name.
// - ReceiveError is ParseError | UnknownJob | InvalidTransition. statusOf(error: ReceiveError) must be
//   exhaustive: adding an error to the union without a status is a compile error.
// - Statuses: UnknownSource 404, InvalidJson 400, InvalidPayload 422, UnknownJob 404, InvalidTransition 409.
// - receive parses the body first. A parse error replies with its status.
// - JobQueued for a job the store has never seen creates a queued job: status 201, body = the job as JSON.
// - Any other event for an unknown job is UnknownJob.
// - For a known job, apply `transition`. A refused transition is InvalidTransition. Otherwise store the new
//   job and reply 200 with it as JSON.
// - An error reply's body is JSON: {"error":"<_tag>","message":"<message>"}.

interface JobBase {
  readonly id: string
  readonly queuedAt: number
}
export interface Queued extends JobBase {
  readonly status: "queued"
}
export interface Running extends JobBase {
  readonly status: "running"
  readonly startedAt: number
  readonly worker: string
}
export interface Failed extends JobBase {
  readonly status: "failed"
  readonly startedAt: number
  readonly worker: string
  readonly finishedAt: number
  readonly reason: string
}
export interface Succeeded extends JobBase {
  readonly status: "succeeded"
  readonly startedAt: number
  readonly worker: string
  readonly finishedAt: number
}
export type Job = Queued | Running | Failed | Succeeded

export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly at: number }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string; readonly at: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string; readonly at: number }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly at: number }

export type Transition =
  | { readonly ok: true; readonly job: Job }
  | { readonly ok: false; readonly error: string }

const refuse = (error: string): Transition => ({ ok: false, error })

export function transition(job: Job, event: JobEvent): Transition {
  if (event.jobId !== job.id) return refuse(`event for ${event.jobId} applied to ${job.id}`)
  switch (event._tag) {
    case "JobQueued":
      if (job.status !== "failed") return refuse(`cannot queue a ${job.status} job`)
      return { ok: true, job: { id: job.id, status: "queued", queuedAt: event.at } }
    case "JobStarted":
      if (job.status !== "queued") return refuse(`cannot start a ${job.status} job`)
      return {
        ok: true,
        job: { id: job.id, status: "running", queuedAt: job.queuedAt, startedAt: event.at, worker: event.worker },
      }
    case "JobFailed":
      if (job.status !== "running") return refuse(`cannot fail a ${job.status} job`)
      return {
        ok: true,
        job: { ...job, status: "failed", finishedAt: event.at, reason: event.reason },
      }
    case "JobSucceeded":
      if (job.status !== "running") return refuse(`cannot succeed a ${job.status} job`)
      return { ok: true, job: { ...job, status: "succeeded", finishedAt: event.at } }
  }
}

export class JobStore {
  #jobs = new Map<string, Job>()
  get(id: string): Job | undefined {
    return this.#jobs.get(id)
  }
  put(job: Job): void {
    this.#jobs.set(job.id, job)
  }
}

export class UnknownSource extends Error {
  readonly _tag = "UnknownSource"
  readonly source: string
  constructor(source: string) {
    super(`unknown source: ${source}`)
    this.name = "UnknownSource"
    this.source = source
  }
}

export class InvalidJson extends Error {
  readonly _tag = "InvalidJson"
  readonly source: string
  constructor(source: string, cause: unknown) {
    super(`${source}: body is not valid JSON`, { cause })
    this.name = "InvalidJson"
    this.source = source
  }
}

export class InvalidPayload extends Error {
  readonly _tag = "InvalidPayload"
  readonly source: string
  readonly problem: string
  constructor(source: string, problem: string) {
    super(`${source}: ${problem}`)
    this.name = "InvalidPayload"
    this.source = source
    this.problem = problem
  }
}

export type ParseError = UnknownSource | InvalidJson | InvalidPayload

export type ParseResult =
  | { readonly ok: true; readonly event: JobEvent }
  | { readonly ok: false; readonly error: ParseError }

type Obj = Record<string, unknown>
const isRecord = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const ok = (event: JobEvent): ParseResult => ({ ok: true, event })
const invalid = (source: string, problem: string): ParseResult => ({ ok: false, error: new InvalidPayload(source, problem) })

function parseEvent(source: string, value: unknown): ParseResult {
  if (!isRecord(value)) return invalid(source, "body must be an object")
  const tag = value["_tag"]
  if (typeof tag !== "string") return invalid(source, "_tag must be a string")
  const jobId = value["jobId"]
  if (typeof jobId !== "string") return invalid(source, "jobId must be a string")
  const at = value["at"]
  if (typeof at !== "number") return invalid(source, "at must be a number")
  switch (tag) {
    case "JobQueued":
      return ok({ _tag: "JobQueued", jobId, at })
    case "JobSucceeded":
      return ok({ _tag: "JobSucceeded", jobId, at })
    case "JobStarted": {
      const worker = value["worker"]
      if (typeof worker !== "string") return invalid(source, "worker must be a string")
      return ok({ _tag: "JobStarted", jobId, worker, at })
    }
    case "JobFailed": {
      const reason = value["reason"]
      if (typeof reason !== "string") return invalid(source, "reason must be a string")
      return ok({ _tag: "JobFailed", jobId, reason, at })
    }
    default:
      return invalid(source, `unknown _tag ${tag}`)
  }
}

export function parseBody(source: string, text: string): ParseResult {
  if (source !== "relay") return { ok: false, error: new UnknownSource(source) }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (e) {
    return { ok: false, error: new InvalidJson(source, e) }
  }
  return parseEvent(source, value)
}

export type Reply = { readonly status: number; readonly body: string }

export type ReceiveError = ParseError

export function statusOf(error: ReceiveError): number {
  return 500
}

export function receive(store: JobStore, source: string, text: string): Reply {
  return { status: 200, body: "{}" }
}
