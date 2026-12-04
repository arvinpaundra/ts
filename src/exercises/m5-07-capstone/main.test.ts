import { expect, test } from "bun:test"
import {
  NotifyFailed,
  ok,
  err,
  runWorker,
  type Job,
  type Result,
  type Summary,
  type QueueUnavailable,
  type WorkerDeps,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type Returns = Expect<Equal<Awaited<ReturnType<typeof runWorker>>, Result<Summary, QueueUnavailable>>>
export function typeChecks(full: WorkerDeps, signal: AbortSignal) {
  const { leases: _leases, ...withoutLeases } = full
  // @ts-expect-error: the lease port is missing
  runWorker(withoutLeases, signal)
  const { notify: _notify, ...withoutNotify } = full
  // @ts-expect-error: the notify port is missing
  runWorker(withoutNotify, signal)
  return runWorker(full, signal)
}

const job = (id: string, payload = '{"text":"hi"}'): Job => ({ id, kind: "deploy", payload, attempt: 1 })

interface Options {
  readonly jobs: Job[]
  readonly whenEmpty?: "close" | "block"
  readonly notifyStatus?: (text: string) => number
  readonly onSend?: () => void
  readonly ackFails?: boolean
}

function fakes(o: Options) {
  const log: string[] = []
  const pending = [...o.jobs]
  const deps: WorkerDeps = {
    queue: {
      take: (signal) => {
        log.push("take")
        const next = pending.shift()
        if (next !== undefined) return Promise.resolve(next)
        if ((o.whenEmpty ?? "close") === "close") return Promise.resolve(null)
        return new Promise((resolve) => {
          if (signal.aborted) return resolve(null)
          signal.addEventListener("abort", () => resolve(null), { once: true })
        })
      },
      ack: async (id) => {
        if (o.ackFails) throw new Error("down")
        log.push(`ack ${id}`)
      },
    },
    clock: { now: () => 1000 },
    logger: { info: (m) => void log.push(`log ${m}`), error: (m) => void log.push(`error ${m}`) },
    notify: {
      send: async (text) => {
        log.push(`send ${text}`)
        o.onSend?.()
        const status = o.notifyStatus?.(text) ?? 200
        return status === 200 ? ok(undefined) : err(new NotifyFailed(status))
      },
    },
    leases: {
      acquire: async (name) => {
        log.push(`lease acquire ${name}`)
        return { name, [Symbol.asyncDispose]: async () => void log.push(`lease release ${name}`) }
      },
    },
    store: {
      open: async () => {
        log.push("store open")
        return {
          save: async (id, outcome, at) => void log.push(`save ${id} ${outcome} ${at}`),
          [Symbol.asyncDispose]: async () => void log.push("store close"),
        }
      },
    },
  }
  return { deps, log }
}

test("processes every job, then releases resources in reverse order", async () => {
  const { deps, log } = fakes({ jobs: [job("a"), job("b")] })
  const result = await runWorker(deps, new AbortController().signal)
  expect(result).toEqual({ ok: true, value: { processed: 2, failed: 0 } })
  expect(log).toEqual([
    "lease acquire worker",
    "store open",
    "take",
    "send hi",
    "save a done 1000",
    "log done a",
    "ack a",
    "take",
    "send hi",
    "save b done 1000",
    "log done b",
    "ack b",
    "take",
    "store close",
    "lease release worker",
  ])
})

test("an invalid job is saved and acked, a failed notify is saved and left for redelivery", async () => {
  const { deps, log } = fakes({
    jobs: [job("a", "nope"), job("b", '{"text":"boom"}'), job("c")],
    notifyStatus: (text) => (text === "boom" ? 503 : 200),
  })
  const result = await runWorker(deps, new AbortController().signal)
  expect(result).toEqual({ ok: true, value: { processed: 1, failed: 2 } })
  expect(log.filter((l) => l.startsWith("save") || l.startsWith("ack"))).toEqual([
    "save a invalid 1000",
    "ack a",
    "save b notify-failed:503 1000",
    "save c done 1000",
    "ack c",
  ])
})

test("an abort while waiting for a job stops the worker and closes everything", async () => {
  const { deps, log } = fakes({ jobs: [], whenEmpty: "block" })
  const controller = new AbortController()
  const running = runWorker(deps, controller.signal)
  await Promise.resolve()
  await Promise.resolve()
  controller.abort()
  const result = await running
  expect(result).toEqual({ ok: true, value: { processed: 0, failed: 0 } })
  expect(log).toEqual(["lease acquire worker", "store open", "take", "store close", "lease release worker"])
})

test("a job in progress finishes when the signal aborts, but no new job starts", async () => {
  const controller = new AbortController()
  const { deps, log } = fakes({ jobs: [job("a"), job("b")], onSend: () => controller.abort() })
  const result = await runWorker(deps, controller.signal)
  expect(result).toEqual({ ok: true, value: { processed: 1, failed: 0 } })
  expect(log.filter((l) => l === "take").length).toBe(1)
  expect(log.slice(-4)).toEqual(["log done a", "ack a", "store close", "lease release worker"])
})

test("an already aborted signal acquires nothing", async () => {
  const { deps, log } = fakes({ jobs: [job("a")] })
  const controller = new AbortController()
  controller.abort()
  const result = await runWorker(deps, controller.signal)
  expect(result).toEqual({ ok: true, value: { processed: 0, failed: 0 } })
  expect(log).toEqual([])
})

test("a failing ack is fatal and still releases everything", async () => {
  const { deps, log } = fakes({ jobs: [job("a"), job("b")], ackFails: true })
  const result = await runWorker(deps, new AbortController().signal)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error.message).toBe("ack failed for a")
  expect(log.filter((l) => l === "take").length).toBe(1)
  expect(log.slice(-2)).toEqual(["store close", "lease release worker"])
})
