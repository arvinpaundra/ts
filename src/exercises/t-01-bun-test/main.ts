import { expect, mock } from "bun:test"
import type { Dispatch, Job } from "./dispatch.ts"

const job: Job = { id: "j1", kind: "deploy" }

export async function checkDispatch(impl: Dispatch): Promise<void> {
  const order: string[] = []
  const healthy = (name: string) =>
    mock(async (_text: string) => {
      order.push(name)
    })
  const a = healthy("a")
  const b = healthy("b")
  const c = healthy("c")

  expect(await impl([{ send: a }, { send: b }, { send: c }], job)).toBe(0)
  for (const n of [a, b, c]) {
    expect(n).toHaveBeenCalledTimes(1)
    expect(n).toHaveBeenCalledWith("deploy j1")
  }
  expect(order).toEqual(["a", "b", "c"])

  const first = healthy("first")
  const down = mock(async (_text: string) => {
    throw new Error("down")
  })
  const last = healthy("last")
  expect(await impl([{ send: first }, { send: down }, { send: last }], job)).toBe(1)
  expect(first).toHaveBeenCalledTimes(1)
  expect(down).toHaveBeenCalledTimes(1)
  expect(last).toHaveBeenCalledTimes(1)

  expect(await impl([{ send: down }, { send: down }], job)).toBe(2)
  expect(await impl([], job)).toBe(0)
}
