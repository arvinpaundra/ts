// Relay's job handling as a value. A Program<A, E, R> describes work that needs an environment R,
// may fail with E and produces an A. Building one runs nothing: only run(program, env) does.
// This is a teaching model, not a production runtime.
//
// Rules:
// - flatMap(p, f): run p, then the program f(value). The first failure stops everything.
// - service<S>()(key): a program that yields env[key] and adds { key: S } to R.
// - provide(p, partial): supply some services now. They leave R and win over the env given to run.
// - catchTag(p, tag, handler): when p fails with an error whose _tag is `tag`, run
//   handler(error) instead. That tag leaves E. Other errors pass through unchanged.
// - handleJob(job) uses the clock, notifier and store services. Steps in order:
//     1. parse job.payload as JSON with a string "text" field; else fail InvalidPayload
//        (message `bad payload for <id>`)
//     2. notifier.send(text); a rejection becomes NotifyFailed
//     3. store.save(job.id, "done", clock.now()); a rejection becomes StoreUnavailable
//   Success gives "done".
// - handleJobSafely(job) is handleJob with InvalidPayload recovered to "invalid" (saved with the
//   store as "invalid") and NotifyFailed recovered to "retry" (nothing saved). StoreUnavailable
//   stays in E.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface Program<out A, out E = never, in R = unknown> {
  readonly run: (env: R) => Promise<Result<A, E>>
  [Symbol.iterator](): Generator<Program<unknown, E, R>, A, unknown>
}

function make<A, E, R>(run: (env: R) => Promise<Result<A, E>>): Program<A, E, R> {
  const self: Program<A, E, R> = {
    run,
    *[Symbol.iterator]() {
      return (yield self) as A
    },
  }
  return self
}

export const succeed = <A>(value: A): Program<A> => make(async () => ok(value))
export const fail = <E>(error: E): Program<never, E> => make(async () => err(error))
export const sync = <A>(thunk: () => A): Program<A> => make(async () => ok(thunk()))
export const promise = <A, E>(thunk: () => Promise<A>, onError: (cause: unknown) => E): Program<A, E> =>
  make(async () => {
    try {
      return ok(await thunk())
    } catch (cause) {
      return err(onError(cause))
    }
  })

export const map = <A, B, E, R>(p: Program<A, E, R>, f: (a: A) => B): Program<B, E, R> =>
  make(async (env) => {
    const r = await p.run(env)
    return r.ok ? ok(f(r.value)) : r
  })

export const flatMap = <A, B, E, R, E2, R2>(
  p: Program<A, E, R>,
  f: (a: A) => Program<B, E2, R2>,
): Program<B, E | E2, R & R2> =>
  make<B, E | E2, R & R2>(async () => {
    throw new Error(`todo: flatMap ${typeof p} ${typeof f}`)
  })

type ErrorOf<Y> = Y extends Program<unknown, infer E, never> ? E : never
type EnvOf<Y> = [Y] extends [Program<unknown, unknown, infer R>] ? R : never

export function gen<Y extends Program<unknown, unknown, never>, A>(
  body: () => Generator<Y, A, unknown>,
): Program<A, ErrorOf<Y>, EnvOf<Y>>
export function gen(body: () => Generator<Program<unknown, unknown, object>, unknown, unknown>) {
  return make(async (env: object) => {
    const it = body()
    let step = it.next()
    while (!step.done) {
      const r = await step.value.run(env)
      if (!r.ok) {
        it.return(undefined)
        return r
      }
      step = it.next(r.value)
    }
    return ok(step.value)
  })
}

export const service =
  <S>() =>
  <K extends string>(key: K): Program<S, never, { readonly [P in K]: S }> =>
    make(async () => {
      throw new Error(`todo: service ${key}`)
    })

type Tagged = { readonly _tag: string }
type TagOf<E> = E extends Tagged ? E["_tag"] : never
const hasTag = (e: unknown, tag: string): e is Tagged =>
  typeof e === "object" && e !== null && "_tag" in e && e._tag === tag

export function catchTag<A, E, R, T extends TagOf<E>, B, E2, R2>(
  p: Program<A, E, R>,
  tag: T,
  handler: (error: Extract<E, { readonly _tag: T }>) => Program<B, E2, R2>,
): Program<A | B, Exclude<E, { readonly _tag: T }> | E2, R & R2>
export function catchTag(
  p: Program<unknown, unknown, object>,
  tag: string,
  handler: (error: unknown) => Program<unknown, unknown, object>,
): Program<unknown, unknown, object> {
  return make(async () => {
    throw new Error(`todo: catchTag ${tag} ${typeof p} ${typeof handler} ${typeof hasTag}`)
  })
}

export function provide<A, E, R, P extends Partial<R>>(
  p: Program<A, E, R>,
  services: P,
): Program<A, E, Omit<R, keyof P>>
export function provide(p: Program<unknown, unknown, object>, services: object): Program<unknown, unknown, object> {
  return make(async () => {
    throw new Error(`todo: provide ${typeof p} ${typeof services}`)
  })
}

export const run = <A, E, R>(p: Program<A, E, R>, env: NoInfer<R>): Promise<Result<A, E>> => p.run(env)

export interface Job {
  readonly id: string
  readonly kind: "email" | "slack" | "http"
  readonly payload: string
  readonly attempt: number
}
export interface Clock {
  now(): number
}
export interface Notifier {
  send(text: string): Promise<void>
}
export interface Store {
  save(jobId: string, outcome: string, at: number): Promise<void>
}

export class InvalidPayload {
  readonly _tag = "InvalidPayload"
  constructor(readonly message: string) {}
}
export class NotifyFailed {
  readonly _tag = "NotifyFailed"
  constructor(readonly cause: unknown) {}
}
export class StoreUnavailable {
  readonly _tag = "StoreUnavailable"
  constructor(readonly cause: unknown) {}
}

export const clock = service<Clock>()("clock")
export const notifier = service<Notifier>()("notifier")
export const store = service<Store>()("store")

function parseText(job: Job): unknown {
  try {
    const data: unknown = JSON.parse(job.payload)
    return typeof data === "object" && data !== null && "text" in data ? data.text : undefined
  } catch {
    return undefined
  }
}

export const handleJob = (job: Job) =>
  gen(function* () {
    return `todo ${parseText(job)} ${job.id}` as string
  })

export const handleJobSafely = (job: Job) => handleJob(job)
