import { expect, test } from "bun:test"
import {
  catchTag,
  fail,
  flatMap,
  gen,
  handleJob,
  handleJobSafely,
  map,
  promise,
  provide,
  run,
  service,
  succeed,
  sync,
  type Clock,
  type InvalidPayload,
  type Job,
  type NotifyFailed,
  type Notifier,
  type Program,
  type Store,
  type StoreUnavailable,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const job = (id: string, payload = '{"text":"hello"}'): Job => ({ id, kind: "slack", payload, attempt: 1 })

type Needs = { readonly clock: Clock } & { readonly notifier: Notifier } & { readonly store: Store }
const handled = handleJob(job("a"))
export type HandleJob = Expect<
  Equal<typeof handled, Program<"done", InvalidPayload | NotifyFailed | StoreUnavailable, Needs>>
>
const safe = handleJobSafely(job("a"))
export type HandleJobSafely = Expect<Equal<typeof safe, Program<"done" | "invalid" | "retry", StoreUnavailable, Needs>>>
const withClock = provide(safe, { clock: { now: () => 1 } })
export type Provided = Expect<
  Equal<typeof withClock, Program<"done" | "invalid" | "retry", StoreUnavailable, { readonly notifier: Notifier; readonly store: Store }>>
>
const mapped = map(succeed(1), (n) => String(n))
export type Mapped = Expect<Equal<typeof mapped, Program<string, never, unknown>>>
const chained = flatMap(service<Clock>()("clock"), () => fail("boom" as const))
export type Chained = Expect<Equal<typeof chained, Program<never, "boom", { readonly clock: Clock }>>>

export function typeChecks(env: Needs) {
  // @ts-expect-error: the store is missing from the environment
  run(handled, { clock: env.clock, notifier: env.notifier })
  // @ts-expect-error: a program that needs services cannot run without an environment
  run(handled)
  // @ts-expect-error: after provide, the clock is no longer required but the rest still is
  run(withClock, { clock: env.clock })
  // @ts-expect-error: "Nope" is not one of the error tags of this program
  catchTag(handled, "Nope", () => succeed("x"))
  const all = provide(withClock, { notifier: env.notifier, store: env.store })
  const done: Promise<unknown> = run(all, {})
  const recovered = catchTag(handled, "InvalidPayload", () => succeed("skipped" as const))
  type E = typeof recovered extends Program<unknown, infer E, never> ? E : never
  const noInvalid: Expect<Equal<E, NotifyFailed | StoreUnavailable>> = true
  return [done, noInvalid]
}

function fakes(opts: { notifyFails?: boolean; storeFails?: boolean } = {}) {
  const log: string[] = []
  const env: Needs = {
    clock: { now: () => 1000 },
    notifier: {
      send: async (text) => {
        log.push(`send ${text}`)
        if (opts.notifyFails) throw new Error("503")
      },
    },
    store: {
      save: async (id, outcome, at) => {
        log.push(`save ${id} ${outcome} ${at}`)
        if (opts.storeFails) throw new Error("db down")
      },
    },
  }
  return { env, log }
}

test("building a program runs nothing; run does the work", async () => {
  const { env, log } = fakes()
  const program = handleJob(job("a"))
  expect(log).toEqual([])
  const result = await run(program, env)
  expect(result).toEqual({ ok: true, value: "done" })
  expect(log).toEqual(["send hello", "save a done 1000"])
})

test("a program is a description: running it twice does the work twice", async () => {
  const { env, log } = fakes()
  const program = handleJob(job("a"))
  await run(program, env)
  await run(program, env)
  expect(log.length).toBe(4)
})

test("a bad payload fails before anything is sent", async () => {
  const { env, log } = fakes()
  const result = await run(handleJob(job("a", "nope")), env)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error._tag).toBe("InvalidPayload")
  if (!result.ok && result.error._tag === "InvalidPayload") expect(result.error.message).toBe("bad payload for a")
  expect(log).toEqual([])
})

test("a rejected send becomes NotifyFailed and nothing is saved", async () => {
  const { env, log } = fakes({ notifyFails: true })
  const result = await run(handleJob(job("a")), env)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error._tag).toBe("NotifyFailed")
  expect(log).toEqual(["send hello"])
})

test("handleJobSafely records invalid jobs and asks for a retry on notify failures", async () => {
  const invalid = fakes()
  expect(await run(handleJobSafely(job("a", "nope")), invalid.env)).toEqual({ ok: true, value: "invalid" })
  expect(invalid.log).toEqual(["save a invalid 1000"])

  const flaky = fakes({ notifyFails: true })
  expect(await run(handleJobSafely(job("b")), flaky.env)).toEqual({ ok: true, value: "retry" })
  expect(flaky.log).toEqual(["send hello"])
})

test("StoreUnavailable is not recovered by handleJobSafely", async () => {
  const { env } = fakes({ storeFails: true })
  const result = await run(handleJobSafely(job("a")), env)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error._tag).toBe("StoreUnavailable")
})

test("gen stops at the first failure and skips the rest", async () => {
  let ran = 0
  const program = gen(function* () {
    const a = yield* succeed(1)
    yield* fail("stop" as const)
    yield* sync(() => ran++)
    return a
  })
  expect(await run(program, {})).toEqual({ ok: false, error: "stop" })
  expect(ran).toBe(0)
})

test("flatMap and map compose, and the first error wins", async () => {
  const ok = flatMap(succeed(2), (n) => map(succeed(n * 10), (m) => m + 1))
  expect(await run(ok, {})).toEqual({ ok: true, value: 21 })
  const bad = flatMap(fail("first"), () => fail("second"))
  expect(await run(bad, {})).toEqual({ ok: false, error: "first" })
})

test("promise turns a rejection into the typed error you choose", async () => {
  const p = promise(
    () => Promise.reject(new Error("x")),
    (cause) => ({ _tag: "Boom" as const, cause }),
  )
  const result = await run(p, {})
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error._tag).toBe("Boom")
})

test("service reads from the environment and provide fills it in early", async () => {
  const { env, log } = fakes()
  const program = provide(handleJob(job("a")), { clock: { now: () => 5 } })
  const result = await run(program, { notifier: env.notifier, store: env.store })
  expect(result).toEqual({ ok: true, value: "done" })
  expect(log).toEqual(["send hello", "save a done 5"])
  expect(await run(service<number>()("n"), { n: 7 })).toEqual({ ok: true, value: 7 })
})

test("catchTag only handles its own tag", async () => {
  const program = gen(function* () {
    yield* fail({ _tag: "A" as const })
    return 1
  })
  const handled = catchTag(program, "A", () => succeed("recovered" as const))
  expect(await run(handled, {})).toEqual({ ok: true, value: "recovered" })
  const other = catchTag(fail({ _tag: "B" as const }), "B", () => fail({ _tag: "C" as const }))
  expect(await run(other, {})).toEqual({ ok: false, error: { _tag: "C" } })
})
