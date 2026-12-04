import { expect, test } from "bun:test"
import {
  collect,
  dispatch,
  forStarted,
  type Handlers,
  type JobEvent,
  type JobFailed,
  type JobStarted,
  type Sink,
  type Source,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const started: JobStarted = { _tag: "JobStarted", jobId: "j1", worker: "w1" }
const failed: JobFailed = { _tag: "JobFailed", jobId: "j1", reason: "oom" }

// @ts-expect-error: (e: JobStarted) => void cannot handle every JobEvent
export const narrow: Handlers = { onEvent: (e: JobStarted) => {} }
export const broad: Handlers = { onEvent: (e: JobEvent) => {} }

export type CollectType = Expect<Equal<ReturnType<typeof collect>, readonly JobEvent[]>>
export function noMutation(events: ReturnType<typeof collect>) {
  // @ts-expect-error: a readonly array has no push
  events.push(failed)
}

export function sinkChecks(startedSink: Sink<JobStarted>, eventSink: Sink<JobEvent>) {
  // @ts-expect-error: a Sink<JobStarted> cannot accept a JobFailed
  const up: Sink<JobEvent> = startedSink
  const down: Sink<JobStarted> = eventSink
  return [up, down]
}
export function sourceChecks(startedSource: Source<JobStarted>, eventSource: Source<JobEvent>) {
  const up: Source<JobEvent> = startedSource
  // @ts-expect-error: a Source<JobEvent> may produce a JobFailed
  const down: Source<JobStarted> = eventSource
  return [up, down]
}

test("collect returns the same events", () => expect(collect([started])).toEqual([started]))
test("dispatch calls every handler for every event", () => {
  const seen: string[] = []
  const a: Handlers = { onEvent: (e) => seen.push(`a:${e._tag}`) }
  const b: Handlers = { onEvent: (e) => seen.push(`b:${e._tag}`) }
  expect(dispatch([a, b], [started, failed])).toBe(4)
  expect(seen).toEqual(["a:JobStarted", "b:JobStarted", "a:JobFailed", "b:JobFailed"])
})
test("forStarted ignores other events", () => {
  const ids: string[] = []
  const h = forStarted((e) => ids.push(e.worker))
  dispatch([h], [started, failed])
  expect(ids).toEqual(["w1"])
})
test("dispatch with no events makes no calls", () => expect(dispatch([broad], [])).toBe(0))
