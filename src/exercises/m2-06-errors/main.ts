
export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly at: number }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string; readonly at: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string; readonly at: number }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly at: number }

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

const absurd = (x: never): never => {
  throw new Error(`unhandled: ${JSON.stringify(x)}`)
}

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

export function statusOf(error: ParseError): number {
  switch (error._tag) {
    case "UnknownSource":
      return 404
    case "InvalidJson":
      return 400
    case "InvalidPayload":
      return 422
    default:
      return absurd(error)
  }
}
