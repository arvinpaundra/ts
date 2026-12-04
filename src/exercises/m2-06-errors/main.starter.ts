// Relay's parser should not throw for a bad webhook: a bad body is expected, so say so in the type.
// The starter throws, and InvalidPayload has no tag. Return errors as values, and make the compiler
// check that every error kind has an HTTP status.
//
// Rules:
// - Three error classes, each extends Error and carries a readonly `_tag` equal to its name:
//   UnknownSource(source), InvalidJson(source, cause), InvalidPayload(source, problem).
//   InvalidJson keeps the original SyntaxError as `cause`.
// - parseBody(source, text) never throws. It returns { ok: true, event } or { ok: false, error }.
// - Only source "relay" exists. Its body is a JobEvent as JSON: { "_tag": "JobStarted", "jobId": "j1", "worker": "w1", "at": 1 }
//   The fields depend on the _tag, as in the JobEvent type below.
// - Any other source is UnknownSource. Text that is not JSON is InvalidJson.
// - A JSON value that is not a valid event is InvalidPayload with a problem: "body must be an object",
//   "_tag must be a string", "unknown _tag <value>", or "<field> must be a string" / "<field> must be a number".
// - statusOf maps UnknownSource to 404, InvalidJson to 400 and InvalidPayload to 422.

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

export function parseBody(source: string, text: string): ParseResult {
  if (source !== "relay") throw new UnknownSource(source)
  const value: any = JSON.parse(text)
  return { ok: true, event: value }
}

export function statusOf(error: ParseError): number {
  switch (error._tag) {
    case "UnknownSource":
      return 404
    case "InvalidJson":
      return 400
    default:
      return absurd(error)
  }
}
