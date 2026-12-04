export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

declare const brand: unique symbol
export type Brand<T, Name extends string> = T & { readonly [brand]: Name }

export type JobId = Brand<string, "JobId">
export type WebhookId = Brand<string, "WebhookId">
export type Ms = Brand<number, "Ms">

export function parseJobId(input: string): Result<JobId, string> {
  if (!/^job_[a-z0-9]+$/.test(input)) return { ok: false, error: `invalid job id: ${input}` }
  return { ok: true, value: input as JobId }
}

export function parseMs(input: number): Result<Ms, string> {
  if (!Number.isInteger(input) || input < 0) return { ok: false, error: `invalid duration: ${input}` }
  return { ok: true, value: input as Ms }
}

declare const phantom: unique symbol
export type ReqState = "unverified" | "verified"
export interface Req<S extends ReqState> {
  readonly body: string
  readonly signature: string
  readonly [phantom]?: S
}

export function receive(body: string, signature: string): Req<"unverified"> {
  return { body, signature }
}

export function sign(body: string, secret: string): string {
  return `${secret}:${body.length}`
}

export function verifySignature(req: Req<"unverified">, secret: string): Result<Req<"verified">, string> {
  if (req.signature !== sign(req.body, secret)) return { ok: false, error: "bad signature" }
  return { ok: true, value: { body: req.body, signature: req.signature } }
}

export function enqueue(req: Req<"verified">, id: JobId, delay: Ms): { id: JobId; body: string; delayMs: number } {
  return { id, body: req.body, delayMs: delay }
}
