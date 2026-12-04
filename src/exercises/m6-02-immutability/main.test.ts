import { expect, test } from "bun:test"
import { addRoute, moveJob, removeRoute, retarget, type RelayState } from "./main.ts"

const base: RelayState = {
  routes: {
    github: [
      { id: "g1", target: "slack" },
      { id: "g2", target: "email" },
    ],
    stripe: [{ id: "s1", target: "http" }],
  },
  counts: {
    github: { queued: 2, running: 1, failed: 0, done: 5 },
    stripe: { queued: 0, running: 0, failed: 1, done: 9 },
  },
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}
deepFreeze(base)

export function misuse(state: RelayState) {
  // @ts-expect-error: routes is readonly
  state.routes = {}
  // @ts-expect-error: the route lists are readonly arrays
  state.routes["github"]?.push({ id: "x", target: "y" })
  // @ts-expect-error: counts are readonly too
  state.counts["github"] = { queued: 0, running: 0, failed: 0, done: 0 }
}

test("addRoute appends and shares everything else", () => {
  const next = addRoute(base, "github", { id: "g3", target: "http" })
  expect(next.routes["github"]?.map((r) => r.id)).toEqual(["g1", "g2", "g3"])
  expect(base.routes["github"]?.length).toBe(2)
  expect(next.routes["stripe"] === base.routes["stripe"]).toBe(true)
  expect(next.counts === base.counts).toBe(true)
  expect(next === base).toBe(false)
})

test("addRoute creates the list for a new source", () => {
  const next = addRoute(base, "gitlab", { id: "l1", target: "slack" })
  expect(next.routes["gitlab"]).toEqual([{ id: "l1", target: "slack" }])
  expect(next.routes["github"] === base.routes["github"]).toBe(true)
})

test("removeRoute drops one route and keeps the other branches", () => {
  const next = removeRoute(base, "github", "g1")
  expect(next.routes["github"]).toEqual([{ id: "g2", target: "email" }])
  expect(next.routes["github"]?.[0] === base.routes["github"]?.[1]).toBe(true)
  expect(next.routes["stripe"] === base.routes["stripe"]).toBe(true)
})

test("removeRoute and retarget return the same state when nothing matches", () => {
  expect(removeRoute(base, "github", "nope") === base).toBe(true)
  expect(removeRoute(base, "nosuch", "g1") === base).toBe(true)
  expect(retarget(base, "github", "nope", "x") === base).toBe(true)
})

test("retarget copies only the changed route", () => {
  const next = retarget(base, "github", "g2", "http")
  expect(next.routes["github"]).toEqual([
    { id: "g1", target: "slack" },
    { id: "g2", target: "http" },
  ])
  expect(next.routes["github"]?.[0] === base.routes["github"]?.[0]).toBe(true)
  expect(next.routes["github"]?.[1] === base.routes["github"]?.[1]).toBe(false)
  expect(next.routes["stripe"] === base.routes["stripe"]).toBe(true)
  expect(next.counts === base.counts).toBe(true)
})

test("moveJob moves one job between statuses", () => {
  const next = moveJob(base, "github", "queued", "running")
  expect(next.counts["github"]).toEqual({ queued: 1, running: 2, failed: 0, done: 5 })
  expect(next.counts["stripe"] === base.counts["stripe"]).toBe(true)
  expect(next.routes === base.routes).toBe(true)
  expect(base.counts["github"]?.queued).toBe(2)
})

test("moveJob returns the same state when there is nothing to move", () => {
  expect(moveJob(base, "github", "failed", "done") === base).toBe(true)
  expect(moveJob(base, "github", "queued", "queued") === base).toBe(true)
  expect(moveJob(base, "nosuch", "queued", "done") === base).toBe(true)
})
