import { expect, test } from "bun:test"
import {
  makeDeps,
  NotifyFailed,
  processJob,
  type ClockPort,
  type Job,
  type JobDeps,
  type LoggerPort,
  type NotifyPort,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const job: Job = { id: "j1", kind: "deploy", payload: "{}", attempt: 1 }
const signal = new AbortController().signal

export type Requirements = Expect<Equal<Parameters<typeof processJob>[0], LoggerPort & NotifyPort & ClockPort>>
export type Built = Expect<Equal<ReturnType<typeof makeDeps>, JobDeps>>
export function typeChecks(env: Parameters<typeof makeDeps>[0]) {
  const deps = makeDeps(env)
  const onlyLogger: LoggerPort = { logger: { info: () => {}, error: () => {} } }
  // @ts-expect-error: processJob also needs notify and clock
  processJob(onlyLogger, job, signal)
  // @ts-expect-error: the clock port is missing
  processJob({ logger: deps.logger, notify: deps.notify }, job, signal)
  // @ts-expect-error: the notify port is missing
  processJob({ logger: deps.logger, clock: deps.clock }, job, signal)
  return processJob(deps, job, signal)
}

function fakes(status: number) {
  const lines: string[] = []
  const sent: string[] = []
  const deps = {
    logger: { info: (m: string) => void lines.push(`I ${m}`), error: (m: string) => void lines.push(`E ${m}`) },
    clock: { now: () => 1000 },
    notify: {
      send: async (text: string) => {
        sent.push(text)
        return status === 200 ? { ok: true as const, value: undefined } : { ok: false as const, error: new NotifyFailed(status) }
      },
    },
  }
  return { deps, lines, sent }
}

test("processJob notifies, logs and succeeds", async () => {
  const { deps, lines, sent } = fakes(200)
  const result = await processJob(deps, job, signal)
  expect(result).toEqual({ ok: true, value: undefined })
  expect(sent).toEqual(["deploy j1 at 1000"])
  expect(lines).toEqual(["I start j1", "I done j1"])
})

test("processJob returns the notify error and logs it", async () => {
  const { deps, lines } = fakes(503)
  const result = await processJob(deps, job, signal)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("NotifyFailed")
    expect(result.error.status).toBe(503)
  }
  expect(lines).toEqual(["I start j1", "E failed j1: notify failed: 503"])
})

test("makeDeps wires logger, clock and notify from the environment", async () => {
  const written: string[] = []
  const posted: string[] = []
  const deps = makeDeps({
    write: (line) => void written.push(line),
    now: () => 42,
    post: async (text) => (posted.push(text), 201),
  })
  deps.logger.info("a")
  deps.logger.error("b")
  expect(written).toEqual(["INFO a", "ERROR b"])
  expect(deps.clock.now()).toBe(42)
  const sent = await deps.notify.send("hello", signal)
  expect(sent).toEqual({ ok: true, value: undefined })
  expect(posted).toEqual(["hello"])
})

test("makeDeps turns a non-2xx status into NotifyFailed", async () => {
  const deps = makeDeps({ write: () => {}, now: () => 0, post: async () => 500 })
  const sent = await deps.notify.send("hello", signal)
  expect(sent.ok).toBe(false)
  if (!sent.ok) expect(sent.error.status).toBe(500)
})

test("processJob runs end to end on the deps makeDeps builds", async () => {
  const written: string[] = []
  const deps = makeDeps({ write: (l) => void written.push(l), now: () => 7, post: async () => 200 })
  const result = await processJob(deps, job, signal)
  expect(result.ok).toBe(true)
  expect(written).toEqual(["INFO start j1", "INFO done j1"])
})
