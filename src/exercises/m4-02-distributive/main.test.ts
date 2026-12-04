import { expect, test } from "bun:test"
import { select } from "./main.ts"
import type { EventOf, IsNever, RelayEvent, TagsWithField, ToArray, ToArrayAll } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type Failed = { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
type Succeeded = { readonly _tag: "JobSucceeded"; readonly jobId: string }

export type OneEvent = Expect<Equal<EventOf<"JobFailed">, Failed>>
export type TwoEvents = Expect<Equal<EventOf<"JobFailed" | "JobSucceeded">, Failed | Succeeded>>
export type AllEvents = Expect<Equal<EventOf<RelayEvent["_tag"]>, RelayEvent>>
export type WithJobId = Expect<Equal<TagsWithField<"jobId">, "JobQueued" | "JobFailed" | "JobSucceeded">>
export type WithReason = Expect<Equal<TagsWithField<"reason">, "JobFailed">>
export type WithNothing = Expect<Equal<TagsWithField<"nope">, never>>
export type NeverIsNever = Expect<Equal<IsNever<never>, true>>
export type StringIsNot = Expect<Equal<IsNever<string>, false>>
export type UnionIsNot = Expect<Equal<IsNever<string | number>, false>>
export type UndefinedIsNot = Expect<Equal<IsNever<undefined>, false>>
export type ArraySplit = Expect<Equal<ToArray<string | number>, string[] | number[]>>
export type ArrayOfNever = Expect<Equal<ToArray<never>, never>>
export type ArrayJoined = Expect<Equal<ToArrayAll<string | number>, (string | number)[]>>
export type ArrayJoinedNever = Expect<Equal<ToArrayAll<never>, never[]>>

const events: readonly RelayEvent[] = [
  { _tag: "JobQueued", jobId: "j1", attempt: 1 },
  { _tag: "JobFailed", jobId: "j1", reason: "timeout" },
  { _tag: "WebhookReceived", source: "github", body: "{}" },
  { _tag: "JobFailed", jobId: "j2", reason: "oom" },
  { _tag: "JobSucceeded", jobId: "j3" },
]

const failed = select(events, "JobFailed")
export type SelectOne = Expect<Equal<typeof failed, Failed[]>>
const finished = select(events, "JobFailed", "JobSucceeded")
export type SelectTwo = Expect<Equal<typeof finished, (Failed | Succeeded)[]>>
const reasons = failed.map((event) => event.reason)
export type ReasonsType = Expect<Equal<typeof reasons, string[]>>

export function typeChecks() {
  // @ts-expect-error: "Nope" is not a tag of RelayEvent
  select(events, "Nope")
  // @ts-expect-error: "JobQueued" events have no reason
  select(events, "JobQueued").map((event) => event.reason)
  // @ts-expect-error: "Nope" is not a tag of RelayEvent
  type Bad = EventOf<"Nope">
}

test("select keeps the matching events in order", () =>
  expect(failed.map((event) => event.jobId)).toEqual(["j1", "j2"]))
test("select with several tags keeps each match", () =>
  expect(select(events, "JobQueued", "JobSucceeded").map((event) => event._tag)).toEqual(["JobQueued", "JobSucceeded"]))
test("select with no tags returns nothing", () => expect(select(events)).toEqual([]))
test("select with no match returns nothing", () => {
  const none: readonly RelayEvent[] = [{ _tag: "JobSucceeded", jobId: "j9" }]
  expect(select(none, "JobFailed")).toEqual([])
})
