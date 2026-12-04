import { afterEach, expect, test } from "bun:test"
import { startApi, type Job, type JobStore } from "./main.ts"

const servers: Bun.Server<undefined>[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop(true)))
})

function start(store: JobStore = memoryStore(), maxBodyBytes = 1024) {
  const server = startApi(store, { maxBodyBytes })
  servers.push(server)
  return { server, url: (path: string) => new URL(path, server.url).href }
}

function memoryStore(): JobStore & { readonly jobs: Map<string, Job> } {
  const jobs = new Map<string, Job>()
  return { jobs, get: (id) => jobs.get(id), set: (id, job) => void jobs.set(id, job) }
}

const post = (url: string, body: string) => fetch(url, { method: "POST", body })
const goodBody = JSON.stringify({ delivery: "d1", items: [{ id: "j1", attempts: 0 }, { id: "j2", attempts: 2 }] })

test("a valid webhook is stored and answered with 202", async () => {
  const store = memoryStore()
  const api = start(store)
  const res = await post(api.url("/hooks/ci"), goodBody)
  expect(res.status).toBe(202)
  expect(res.headers.get("content-type")).toContain("application/json")
  expect(await res.json()).toEqual({ accepted: 2 })
  expect(store.jobs.get("j2")).toEqual({ id: "j2", source: "ci", attempts: 2 })
})

test("an unknown source is 404 unknown_source", async () => {
  const api = start()
  const res = await post(api.url("/hooks/github"), goodBody)
  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: "unknown_source" })
})

test("a body that fails decoding is 400 with the error path, and nothing is stored", async () => {
  const store = memoryStore()
  const api = start(store)
  const bad = JSON.stringify({ delivery: "d1", items: [{ id: "j1", attempts: 0 }, { id: "j2", attempts: 0 }, { id: 7, attempts: 0 }] })
  const res = await post(api.url("/hooks/cron"), bad)
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: "invalid_body", detail: "body.items[2].id: expected string" })
  expect(store.jobs.size).toBe(0)
})

test("invalid JSON is 400, not a crash", async () => {
  const api = start()
  const res = await post(api.url("/hooks/ci"), "{oops")
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: "invalid_body", detail: "body: not valid JSON" })
})

test("a body over the limit is 413", async () => {
  const api = start(memoryStore(), 64)
  const res = await post(api.url("/hooks/ci"), goodBody.padEnd(500, " "))
  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: "too_large" })
})

test("a streamed body without a content-length is still limited", async () => {
  const api = start(memoryStore(), 64)
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const chunk = new TextEncoder().encode("x".repeat(40))
      controller.enqueue(chunk)
      controller.enqueue(chunk)
      controller.close()
    },
  })
  const res = await fetch(api.url("/hooks/ci"), { method: "POST", body: stream })
  expect(res.status).toBe(413)
})

test("GET /jobs/:id returns the job or 404", async () => {
  const store = memoryStore()
  const api = start(store)
  store.set("j1", { id: "j1", source: "cron", attempts: 1 })
  const found = await fetch(api.url("/jobs/j1"))
  expect(found.status).toBe(200)
  expect(await found.json()).toEqual({ id: "j1", source: "cron", attempts: 1 })
  const missing = await fetch(api.url("/jobs/nope"))
  expect(missing.status).toBe(404)
  expect(await missing.json()).toEqual({ error: "not_found" })
})

test("an unknown path and a wrong method are JSON 404s", async () => {
  const api = start()
  const path = await fetch(api.url("/nowhere"))
  expect(path.status).toBe(404)
  expect(path.headers.get("content-type")).toContain("application/json")
  expect(await path.json()).toEqual({ error: "not_found" })
  const method = await fetch(api.url("/jobs/j1"), { method: "DELETE" })
  expect(method.status).toBe(404)
  expect(await method.json()).toEqual({ error: "not_found" })
})

test("a handler that throws is a JSON 500 that does not leak the message", async () => {
  const broken: JobStore = {
    get: () => undefined,
    set: () => {
      throw new Error("disk full: /var/lib/relay")
    },
  }
  const api = start(broken)
  const res = await post(api.url("/hooks/ci"), goodBody)
  expect(res.status).toBe(500)
  expect(await res.text()).toBe('{"error":"internal"}')
})
