// Relay mixes up ids. A WebhookId was passed where a JobId belongs, a delay in seconds went into a
// field that wants milliseconds, and an unverified request reached the queue. All of it compiled
// because every id is `string` and every duration is `number`. Make the compiler tell them apart.
//
// Rules:
// - JobId and WebhookId are branded strings, Ms is a branded number. A plain string is not a JobId,
//   a JobId is not a WebhookId, and a JobId still works wherever a string is expected.
// - parseJobId(input) accepts "job_" followed by lowercase letters or digits. Anything else gives
//   { ok: false, error: "invalid job id: <input>" }.
// - parseMs(input) accepts non-negative integers. Anything else gives
//   { ok: false, error: "invalid duration: <input>" }.
// - Req<S> carries its state S only in the type (a phantom). receive() returns Req<"unverified">.
// - verifySignature(req, secret) takes only Req<"unverified">. It returns Req<"verified"> when the
//   signature equals sign(body, secret), otherwise { ok: false, error: "bad signature" }.
// - enqueue(req, id, delay) only accepts a Req<"verified">, a JobId and an Ms.

export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

declare const brand: unique symbol
export type Brand<T, Name extends string> = T & { readonly [brand]: Name }

export type JobId = string
export type WebhookId = string
export type Ms = number

export function parseJobId(input: string): Result<JobId, string> {
  if (!/^job_[a-z0-9]+$/.test(input)) return { ok: false, error: `invalid job id: ${input}` }
  return { ok: true, value: input }
}

export function parseMs(input: number): Result<Ms, string> {
  if (!Number.isInteger(input) || input < 0) return { ok: false, error: `invalid duration: ${input}` }
  return { ok: true, value: input }
}

export type ReqState = "unverified" | "verified"
export interface Req<S extends ReqState> {
  readonly body: string
  readonly signature: string
}

export function receive(body: string, signature: string): Req<"unverified"> {
  return { body, signature }
}

export function sign(body: string, secret: string): string {
  return `${secret}:${body.length}`
}

export function verifySignature(req: Req<ReqState>, secret: string): Result<Req<"verified">, string> {
  if (req.signature !== sign(req.body, secret)) return { ok: false, error: "bad signature" }
  return { ok: true, value: { body: req.body, signature: req.signature } }
}

export function enqueue(req: Req<ReqState>, id: string, delay: number): { id: JobId; body: string; delayMs: number } {
  return { id, body: req.body, delayMs: delay }
}
