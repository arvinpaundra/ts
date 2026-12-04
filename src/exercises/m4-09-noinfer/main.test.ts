import { expect, test } from "bun:test"
import { createMachine, withDefault } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export function typeChecks() {
  const m = createMachine({ states: ["idle", "running", "done"], initial: "idle" })
  type S = ReturnType<typeof m.state>
  const exact: Expect<Equal<S, "idle" | "running" | "done">> = true

  // @ts-expect-error: "stopped" is not one of the states
  createMachine({ states: ["idle", "running"], initial: "stopped" })
  // @ts-expect-error: "paused" is not one of the states
  m.transition("paused")

  const w = withDefault(["info", "warn", "error"], "info")
  const level: Expect<Equal<ReturnType<typeof w.pick>, "info" | "warn" | "error">> = true
  // @ts-expect-error: "debug" is not one of the values
  withDefault(["info", "warn"], "debug")
  return [exact, level]
}

test("a machine starts in its initial state", () => {
  const m = createMachine({ states: ["idle", "running"], initial: "idle" })
  expect(m.state()).toBe("idle")
})

test("transition moves to a known state", () => {
  const m = createMachine({ states: ["idle", "running"], initial: "idle" })
  m.transition("running")
  expect(m.state()).toBe("running")
})

test("transition throws for an unknown state at runtime", () => {
  const m = createMachine<string>({ states: ["idle", "running"], initial: "idle" })
  expect(() => m.transition("paused")).toThrow("unknown state: paused")
})

test("pick returns a value or the fallback", () => {
  const w = withDefault(["info", "warn"], "info")
  expect(w.pick(1)).toBe("warn")
  expect(w.pick(9)).toBe("info")
})
