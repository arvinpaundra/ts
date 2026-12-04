import { Story } from "effect/ui/testing"
import { expect, test } from "bun:test"
import { Effect } from "effect"
import { KeyValueStore } from "effect/persistence"
import { ProgressStore } from "../services/ProgressStore.ts"
import { ModuleProgressMessage, ModuleProgressNoDeps, ToggleLesson } from "./ModuleProgress.ts"

const props = {
  module: "M2 · Modeling the domain",
  lessons: [{ id: "m2/discriminated-unions", title: "Discriminated unions", href: "/m2/discriminated-unions/" }],
  current: "m2/discriminated-unions"
}

test("ProgressStore toggles a lesson on and off, persisted in the KeyValueStore", () =>
  Effect.gen(function*() {
    const store = yield* ProgressStore
    expect(yield* store.get).toEqual([])
    expect(yield* store.toggle("m1/a")).toEqual(["m1/a"])
    expect(yield* store.get).toEqual(["m1/a"])
    expect(yield* store.toggle("m1/a")).toEqual([])
  }).pipe(Effect.provide(ProgressStore.layer), Effect.provide(KeyValueStore.layerMemory), Effect.runPromise))

test("clicking toggle issues ToggleLesson for the current lesson; a failure shows the reason", () =>
  Effect.gen(function*() {
    const s = yield* Story.make(ModuleProgressNoDeps, props)
    s.loaded("progress", [])
    s.send(ModuleProgressMessage.ClickedToggleDone())
      .expectExact(ToggleLesson.make({ id: "m2/discriminated-unions" }))
      .resolve(ToggleLesson, ModuleProgressMessage.FailedToggleLesson({ reason: "quota" }))
    expect(s.model.error).toBe("quota")
  }).pipe(Effect.scoped, Effect.runPromise))

test("without a current lesson, clicking toggle does nothing", () =>
  Effect.gen(function*() {
    const s = yield* Story.make(ModuleProgressNoDeps, { ...props, current: null })
    s.loaded("progress", [])
    s.send(ModuleProgressMessage.ClickedToggleDone())
    expect(s.model.error).toBeNull()
  }).pipe(Effect.scoped, Effect.runPromise))
