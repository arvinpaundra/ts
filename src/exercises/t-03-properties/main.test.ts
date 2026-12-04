import { expect, test } from "bun:test"
import { backoff } from "./schedule.ts"
import type { Backoff } from "./schedule.ts"
import { codec } from "./codec.ts"
import type { Codec, Job } from "./codec.ts"
import { checkBackoff, checkRoundTrip } from "./main.ts"

const noCap: Backoff = (attempt, baseMs) => baseMs * 2 ** attempt
const shiftOverflow: Backoff = (attempt, baseMs, capMs) => Math.min(capMs, baseMs * (1 << attempt))
const wraps: Backoff = (attempt, baseMs, capMs) => backoff(attempt % 10, baseMs, capMs)
const overshoots: Backoff = (attempt, baseMs, capMs) => {
  const previous = baseMs * 2 ** Math.max(0, attempt - 1)
  return previous >= capMs ? capMs : baseMs * 2 ** attempt
}

const pipes: Codec = {
  encode: (job) => [job.id, job.kind, job.payload, job.attempt].join("|"),
  decode: (text) => {
    const [id = "", kind = "", payload = "", attempt = "0"] = text.split("|")
    return { id, kind: kind as Job["kind"], payload, attempt: Number(attempt) }
  },
}
const trims: Codec = {
  encode: codec.encode,
  decode: (text) => {
    const job = codec.decode(text)
    return { ...job, payload: job.payload.trim() }
  },
}
const zeroBecomesOne: Codec = {
  encode: codec.encode,
  decode: (text) => {
    const job = codec.decode(text)
    return { ...job, attempt: job.attempt || 1 }
  },
}

test("the real backoff passes", () => checkBackoff(backoff))
test("catches a backoff without a cap", () => expect(() => checkBackoff(noCap)).toThrow())
test("catches a 32-bit overflow at large attempts", () => expect(() => checkBackoff(shiftOverflow)).toThrow())
test("catches a backoff that wraps around", () => expect(() => checkBackoff(wraps)).toThrow())
test("catches a backoff that overshoots the cap", () => expect(() => checkBackoff(overshoots)).toThrow())

test("the real codec passes", () => checkRoundTrip(codec))
test("catches a separator that appears in the payload", () => expect(() => checkRoundTrip(pipes)).toThrow())
test("catches a decoder that trims whitespace", () => expect(() => checkRoundTrip(trims)).toThrow())
test("catches attempt 0 turning into 1", () => expect(() => checkRoundTrip(zeroBecomesOne)).toThrow())
