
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

export class UnknownJob extends Error {
  readonly _tag = "UnknownJob"
  readonly jobId: string
  constructor(jobId: string) {
    super(`unknown job: ${jobId}`)
    this.name = "UnknownJob"
    this.jobId = jobId
  }
}

export class InvalidTransition extends Error {
  readonly _tag = "InvalidTransition"
  readonly jobId: string
  readonly reason: string
  constructor(jobId: string, reason: string) {
    super(reason)
    this.name = "InvalidTransition"
    this.jobId = jobId
    this.reason = reason
  }
}

export type ReceiveError = ParseError | UnknownJob | InvalidTransition

export function statusOf(error: ReceiveError): number {
  switch (error._tag) {
    case "UnknownSource":
    case "UnknownJob":
      return 404
    case "InvalidJson":
      return 400
    case "InvalidPayload":
      return 422
    case "InvalidTransition":
      return 409
  }
}

const reply = (status: number, value: unknown): Reply => ({ status, body: JSON.stringify(value) })
const replyError = (error: ReceiveError): Reply =>
  reply(statusOf(error), { error: error._tag, message: error.message })

export function receive(store: JobStore, source: string, text: string): Reply {
  const parsed = parseBody(source, text)
  if (!parsed.ok) return replyError(parsed.error)
  const event = parsed.event
  const job = store.get(event.jobId)
  if (job === undefined) {
    if (event._tag !== "JobQueued") return replyError(new UnknownJob(event.jobId))
    const created: Job = { id: event.jobId, status: "queued", queuedAt: event.at }
    store.put(created)
    return reply(201, created)
  }
  const next = transition(job, event)
  if (!next.ok) return replyError(new InvalidTransition(job.id, next.error))
  store.put(next.job)
  return reply(200, next.job)
}
