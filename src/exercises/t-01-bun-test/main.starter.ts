// Relay's `dispatch(notifiers, job)` sends `<kind> <id>` to every notifier. You are not writing
// dispatch: you are writing the TEST for it, as a function. `checkDispatch(impl)` runs any
// implementation of Dispatch and throws if it misbehaves. main.test.ts runs it against the
// correct dispatch (must pass) and against several broken ones (each must make it throw).
//
// Rules:
// - A Notifier is `{ send }`. Make `send` with mock(): `mock(async (_text: string) => {})` records
//   its calls, and `mock(async (_text: string) => { throw new Error("down") })` is a notifier
//   that is down.
// - Every notifier receives exactly one call, with the text `<kind> <id>`.
// - The notifiers are called in the order they were given.
// - A notifier that rejects does not stop the ones after it, and dispatch resolves with the
//   number of notifiers that failed (0 when all succeeded).
// - Never rely on a real network or timer. Use the Notifier interface only.
import { expect, mock } from "bun:test"
import type { Dispatch, Job } from "./dispatch.ts"

const job: Job = { id: "j1", kind: "deploy" }

export async function checkDispatch(impl: Dispatch): Promise<void> {
  const only = mock(async (_text: string) => {})
  await impl([{ send: only }], job)
  expect(only).toHaveBeenCalled()
}
