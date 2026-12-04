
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
  if (r.ok) return r.value
  yield r
  throw new Error("unreachable: gen never resumes a failed block")
}

export function gen<Y extends Err<unknown>, A>(body: () => Generator<Y, A, unknown>): Result<A, ErrorOf<Y>>
export function gen(body: () => Generator<Err<unknown>, unknown, unknown>): Result<unknown, unknown> {
  const it = body()
  const step = it.next()
  if (step.done) return ok(step.value)
  it.return(undefined)
  return step.value
}

export const handle = (w: RawWebhook, c: Config) =>
  gen(function* () {
    const parsed = yield* unwrap(parse(w))
    const queue = yield* unwrap(findRoute(c.routes, w.source))
    const payload = yield* unwrap(checkSize(parsed.payload, c.maxBytes))
    const job = yield* unwrap(buildJob(c.jobId, { ...parsed, payload }))
    return { queue, job }
  })
