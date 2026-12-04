import { expect, test } from "bun:test"
import { makeFakeStore, runStoreContract } from "./main.ts"
import type { Job, JobStore } from "./main.ts"

const rejection = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p
    return "resolved"
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}
const rejects = async (p: Promise<unknown>): Promise<boolean> => (await rejection(p)) !== "resolved"

type Bug = "none" | "lifo" | "claim-keeps-queued" | "overwrite-duplicate" | "complete-anything" | "leaks-state" | "complete-queued"

function mutantStore(bug: Bug): JobStore {
  const jobs = new Map<string, Job>()
  return {
    async enqueue(job) {
      if (bug !== "overwrite-duplicate" && jobs.has(job.id)) throw new Error(`duplicate ${job.id}`)
      jobs.set(job.id, { id: job.id, kind: job.kind, status: "queued" })
    },
    async claim() {
      const queued = [...jobs.values()].filter((j) => j.status === "queued")
      const job = bug === "lifo" ? queued[queued.length - 1] : queued[0]
      if (job === undefined) return undefined
      if (bug !== "claim-keeps-queued") jobs.set(job.id, { ...job, status: "running" })
      return { ...job, status: "running" }
    },
    async complete(id) {
      const job = jobs.get(id)
      if (job === undefined) throw new Error(`not running: ${id}`)
      if (bug !== "complete-anything" && bug !== "complete-queued" && job.status !== "running") throw new Error(`not running: ${id}`)
      if (bug === "complete-queued" && job.status === "done") throw new Error(`not running: ${id}`)
      jobs.set(id, { ...job, status: "done" })
    },
    async get(id) {
      const job = jobs.get(id)
      return bug === "leaks-state" ? job : job === undefined ? undefined : { ...job }
    },
  }
}

test("the fake satisfies your contract", async () => {
  await runStoreContract(makeFakeStore)
})

test("the fake claims the oldest queued job and marks it running", async () => {
  const store = makeFakeStore()
  await store.enqueue({ id: "a", kind: "email" })
  await store.enqueue({ id: "b", kind: "sms" })
  expect(await store.claim()).toEqual({ id: "a", kind: "email", status: "running" })
  expect(await store.claim()).toEqual({ id: "b", kind: "sms", status: "running" })
  expect(await store.claim()).toBe(undefined)
})

test("the fake rejects duplicates and bad completes", async () => {
  const store = makeFakeStore()
  await store.enqueue({ id: "a", kind: "email" })
  expect(await rejection(store.enqueue({ id: "a", kind: "sms" }))).toBe("duplicate a")
  expect(await rejection(store.complete("a"))).toBe("not running: a")
  expect(await rejection(store.complete("zzz"))).toBe("not running: zzz")
  expect(await store.get("a")).toEqual({ id: "a", kind: "email", status: "queued" })
})

test("the correct reference store passes the contract", async () => {
  await runStoreContract(() => mutantStore("none"))
})
test("catches a store that claims the newest job", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("lifo")))).toBe(true)
})
test("catches a store that hands out a claimed job again", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("claim-keeps-queued")))).toBe(true)
})
test("catches a store that overwrites duplicates", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("overwrite-duplicate")))).toBe(true)
})
test("catches a store that completes jobs that are not running", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("complete-anything")))).toBe(true)
})
test("catches a store that completes a queued job", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("complete-queued")))).toBe(true)
})
test("catches a store whose get leaks its internal state", async () => {
  expect(await rejects(runStoreContract(() => mutantStore("leaks-state")))).toBe(true)
})
