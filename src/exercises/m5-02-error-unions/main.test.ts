import { expect, test } from "bun:test"
import {
  err,
  handleJob,
  InvalidPayload,
  NotifyFailed,
  ok,
  QueueUnavailable,
  recoverNotify,
  Requeue,
  toHttpStatus,
  type AppError,
  type HandleError,
  type Job,
  type Result,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const signal = new AbortController().signal
const job = (payload: string): Job => ({ id: "j1", kind: "deploy", payload, attempt: 1 })

export function typeChecks() {
  const handled = handleJob(
    { queue: { ack: async () => {} }, notify: { send: async () => ok(undefined) } },
    job("{}"),
    signal,
  )
  type Handled = Expect<Equal<Awaited<typeof handled>, Result<void, InvalidPayload | NotifyFailed | QueueUnavailable>>>
  const recovered = recoverNotify(() => handled, 1)
  type Recovered = Expect<
    Equal<Awaited<typeof recovered>, Result<void, InvalidPayload | QueueUnavailable | Requeue>>
  >
  const proof: [Handled, Recovered] = [true, true]
  return proof
}
export function misuse(e: AppError, recovered: Awaited<ReturnType<typeof recoverNotify>>) {
  // @ts-expect-error: after recoverNotify the error can no longer be NotifyFailed
  const status: NotifyFailed = recovered.ok ? undefined : recovered.error
  // @ts-expect-error: "Other" is not a tag of AppError
  if (e._tag === "Other") return status
  return toHttpStatus(e)
}

function fakes(sendResult: Result<void, NotifyFailed>, ackFails = false) {
  const log: string[] = []
  const deps = {
    queue: {
      ack: async (id: string) => {
        if (ackFails) throw new Error("down")
        log.push(`ack ${id}`)
      },
    },
    notify: { send: async (text: string) => (log.push(`send ${text}`), sendResult) },
  }
  return { deps, log }
}

test("handleJob notifies then acknowledges", async () => {
  const { deps, log } = fakes(ok(undefined))
  const result = await handleJob(deps, job('{"text":"hello"}'), signal)
  expect(result).toEqual({ ok: true, value: undefined })
  expect(log).toEqual(["send hello", "ack j1"])
})

test("handleJob rejects a bad payload without sending or acking", async () => {
  const { deps, log } = fakes(ok(undefined))
  for (const payload of ["not json", "{}", '{"text":5}', "null"]) {
    const result = await handleJob(deps, job(payload), signal)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error._tag).toBe("InvalidPayload")
      expect(result.error.message).toBe("bad payload for j1")
    }
  }
  expect(log).toEqual([])
})

test("handleJob returns NotifyFailed and does not ack", async () => {
  const { deps, log } = fakes(err(new NotifyFailed(503)))
  const result = await handleJob(deps, job('{"text":"x"}'), signal)
  expect(result.ok).toBe(false)
  if (!result.ok && result.error instanceof NotifyFailed) expect(result.error.status).toBe(503)
  else expect(true).toBe(false)
  expect(log).toEqual(["send x"])
})

test("handleJob maps a failing ack to QueueUnavailable", async () => {
  const { deps } = fakes(ok(undefined), true)
  const result = await handleJob(deps, job('{"text":"x"}'), signal)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("QueueUnavailable")
    expect(result.error.message).toBe("ack failed for j1")
  }
})

const script = (results: Result<void, HandleError>[]) => {
  let calls = 0
  return {
    calls: () => calls,
    run: async () => results[Math.min(calls++, results.length - 1)] ?? ok(undefined),
  }
}

test("recoverNotify retries a 5xx and succeeds", async () => {
  const s = script([err(new NotifyFailed(503)), err(new NotifyFailed(500)), ok(undefined)])
  const result = await recoverNotify(s.run, 2)
  expect(result).toEqual({ ok: true, value: undefined })
  expect(s.calls()).toBe(3)
})

test("recoverNotify turns a persistent 5xx into Requeue", async () => {
  const s = script([err(new NotifyFailed(502))])
  const result = await recoverNotify(s.run, 2)
  expect(s.calls()).toBe(3)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("Requeue")
    expect(result.error.message).toBe("notify 502")
  }
})

test("recoverNotify does not retry a 4xx and maps it to InvalidPayload", async () => {
  const s = script([err(new NotifyFailed(404))])
  const result = await recoverNotify(s.run, 5)
  expect(s.calls()).toBe(1)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("InvalidPayload")
    expect(result.error.message).toBe("rejected 404")
  }
})

test("recoverNotify passes other errors through unchanged", async () => {
  const e = new QueueUnavailable("down")
  const s = script([err(e)])
  const result = await recoverNotify(s.run, 3)
  expect(s.calls()).toBe(1)
  expect(result).toEqual({ ok: false, error: e })
})

test("toHttpStatus maps every error", () => {
  expect(toHttpStatus(new InvalidPayload("x"))).toBe(422)
  expect(toHttpStatus(new NotifyFailed(500))).toBe(502)
  expect(toHttpStatus(new QueueUnavailable("x"))).toBe(503)
  expect(toHttpStatus(new Requeue("x"))).toBe(202)
})
