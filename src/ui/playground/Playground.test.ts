import { expect, test } from "bun:test"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import { EmitOutput, PlaygroundMessage as M, PlaygroundNoDeps, RunCode } from "./Playground.ts"

const props = { id: "p1", title: "t", file: "main.ts", code: "const a = 1", tests: "test" }
const result = { logs: [], tests: [{ name: "adds", ok: true, message: null }], error: null }

test("Run issues RunCode with tests, shows the Tests tab, and stores the result", () =>
  Effect.gen(function*() {
    const s = yield* Story.make(PlaygroundNoDeps, props)
    s.send(M.RequestedRun())
      .expectExact(RunCode.make({ id: "p1", withTests: true }))
    expect(s.model.running).toBe(true)
    expect(s.model.tab).toBe("tests")
    s.resolve(RunCode, M.CompletedRunCode({ result }))
    expect(s.model.running).toBe(false)
    expect(s.model.run).toEqual(result)
  }).pipe(Effect.scoped, Effect.runPromise))

test("the .d.ts tab compiles once, and an edit makes it compile again", () =>
  Effect.gen(function*() {
    const s = yield* Story.make(PlaygroundNoDeps, props)
    const emitted = { js: "export {}", dts: "export {}" }
    s.send(M.PickedTab({ tab: "dts" }))
      .expectExact(EmitOutput.make({ id: "p1" }))
      .resolve(EmitOutput, M.SucceededEmitOutput({ emitted }))
    s.send(M.PickedTab({ tab: "js" }))
    expect(s.model.tab).toBe("js")
    s.send(M.ChangedCode({ code: "const b = 2" }))
    expect(s.model.emitted).toBe(null)
  }).pipe(Effect.scoped, Effect.runPromise))

test("Reset restores the starting code", () =>
  Effect.gen(function*() {
    const s = yield* Story.make(PlaygroundNoDeps, props)
    s.send(M.ChangedCode({ code: "changed" })).send(M.ClickedReset())
    expect(s.model.code).toBe("const a = 1")
  }).pipe(Effect.scoped, Effect.runPromise))
