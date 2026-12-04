import { Story } from "effect/ui/testing"
import { expect, test } from "bun:test"
import { Effect } from "effect"
import { ExhaustiveSwitch, ExhaustiveSwitchMessage, missing } from "./ExhaustiveSwitch.ts"

test("missing lists unhandled tags in declaration order", () => {
  expect(missing(["JobStarted"])).toEqual(["JobQueued", "JobFailed", "JobSucceeded"])
  expect(missing(["JobQueued", "JobStarted", "JobFailed", "JobSucceeded"])).toEqual([])
})

test("toggling cases adds and removes them", () =>
  Effect.gen(function*() {
    const story = yield* Story.make(ExhaustiveSwitch, {})
    story.send(ExhaustiveSwitchMessage.ToggledCase({ tag: "JobFailed" }))
      .send(ExhaustiveSwitchMessage.ToggledCase({ tag: "JobSucceeded" }))
    expect(missing(story.model.handled)).toEqual([])
    story.send(ExhaustiveSwitchMessage.ToggledCase({ tag: "JobQueued" }))
    expect(missing(story.model.handled)).toEqual(["JobQueued"])
  }).pipe(Effect.scoped, Effect.runPromise))
