// Relay's intake is four steps that can each fail: parse the body, find the route, check the size,
// build the job. Chained with flatMap the steps nest (see handleWithFlatMap). Do-notation writes the
// same thing as straight-line code: yield* unwraps a Result, and the first failure ends the block.
// Implement unwrap, gen and handle. The overload below is given: callers see it, the second
// signature is the loose implementation.
//
// Rules:
// - unwrap(r) returns the value of a successful Result. For a failed Result it yields r (and is
//   never resumed).
// - gen(body) runs the block. If the block returns a value, the result is ok(value). If the block
//   yields a failed Result, the result is that failure and the rest of the block does NOT run.
//   Call it.return(undefined) on an abandoned block so its finally blocks run.
// - The error type of gen is the union of the errors of every unwrap in the block, inferred.
// - handle(webhook, config) does parse, findRoute, checkSize and buildJob in order with gen, and
//   returns ok({ queue, job }) or the first error. Its result must behave like handleWithFlatMap.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export type Err<E> = { readonly ok: false; readonly error: E }
export type ErrorOf<Y> = Y extends Err<infer E> ? E : never
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface RawWebhook {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}
export interface Job {
  readonly id: string
  readonly kind: "email" | "slack" | "http"
  readonly payload: string
  readonly attempt: number
}
export interface Parsed {
  readonly kind: Job["kind"]
  readonly payload: string
}
export interface Routed {
  readonly queue: string
  readonly job: Job
}
export type ParseError = { readonly _tag: "ParseError"; readonly reason: string }
export type RouteNotFound = { readonly _tag: "RouteNotFound"; readonly source: string }
export type TooLarge = { readonly _tag: "TooLarge"; readonly size: number; readonly max: number }
export type InvalidJob = { readonly _tag: "InvalidJob"; readonly reason: string }
export type HandleError = ParseError | RouteNotFound | TooLarge | InvalidJob

export interface Config {
  readonly routes: Readonly<Record<string, string>>
  readonly maxBytes: number
  readonly jobId: string
}

export const parse = (w: RawWebhook): Result<Parsed, ParseError> => {
  const i = w.body.indexOf(":")
  const kind = w.body.slice(0, i)
  if (i < 0) return err({ _tag: "ParseError", reason: "expected kind:payload" })
  if (kind !== "email" && kind !== "slack" && kind !== "http") return err({ _tag: "ParseError", reason: `unknown kind ${kind}` })
  return ok({ kind, payload: w.body.slice(i + 1) })
}

export const findRoute = (routes: Readonly<Record<string, string>>, source: string): Result<string, RouteNotFound> => {
  const queue = routes[source]
  return queue === undefined ? err({ _tag: "RouteNotFound", source }) : ok(queue)
}

export const checkSize = (payload: string, max: number): Result<string, TooLarge> =>
  payload.length > max ? err({ _tag: "TooLarge", size: payload.length, max }) : ok(payload)

export const buildJob = (id: string, parsed: Parsed): Result<Job, InvalidJob> =>
  id === "" ? err({ _tag: "InvalidJob", reason: "empty id" }) : ok({ id, kind: parsed.kind, payload: parsed.payload, attempt: 0 })

export const flatMap =
  <A, B, F>(f: (a: A) => Result<B, F>) =>
  <E>(r: Result<A, E>): Result<B, E | F> =>
    r.ok ? f(r.value) : r

export const handleWithFlatMap = (w: RawWebhook, c: Config): Result<Routed, HandleError> =>
  flatMap((parsed: Parsed) =>
    flatMap((queue: string) =>
      flatMap((payload: string) =>
        flatMap((job: Job): Result<Routed, never> => ok({ queue, job }))(buildJob(c.jobId, { ...parsed, payload })),
      )(checkSize(parsed.payload, c.maxBytes)),
    )(findRoute(c.routes, w.source)),
  )(parse(w))

export function* unwrap<A, E>(r: Result<A, E>): Generator<Err<E>, A, unknown> {
  throw new Error("todo")
}

export function gen<Y extends Err<unknown>, A>(body: () => Generator<Y, A, unknown>): Result<A, ErrorOf<Y>>
export function gen(body: () => Generator<Err<unknown>, unknown, unknown>): Result<unknown, unknown> {
  throw new Error("todo")
}

export const handle = (w: RawWebhook, c: Config): Result<Routed, HandleError> => handleWithFlatMap(w, c)
