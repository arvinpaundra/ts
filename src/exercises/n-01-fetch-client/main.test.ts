import { expect, test } from "bun:test"
import { createClient, type ClientError, type FetchFn, type Job, type PathParams, type Result } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type NoParams = Expect<Equal<PathParams<"/jobs">, {}>>
export type OneParam = Expect<Equal<PathParams<"/jobs/:id/cancel">, { id: string }>>

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } })

function fake(reply: (request: Request) => Response | Promise<Response>) {
  const seen: Request[] = []
  const fetchFn: FetchFn = async (request) => {
    seen.push(request)
    return reply(request)
  }
  return { fetchFn, seen }
}

export async function typeChecks() {
  const client = createClient(fake(() => json({})).fetchFn, "http://relay.test")
  const r = await client.request("GET /jobs/:id", { params: { id: "j1" } })
  type R = Expect<Equal<typeof r, Result<Job, ClientError>>>
  const check: R = true
  // @ts-expect-error: the path has an :id param, so params must have `id`
  client.request("GET /jobs/:id", { params: {} })
  // @ts-expect-error: "sorce" is not a param of this path
  client.request("GET /jobs/:id", { params: { sorce: "x" } })
  // @ts-expect-error: POST /jobs needs a body
  client.request("POST /jobs", { params: {} })
  // @ts-expect-error: no such endpoint
  client.request("GET /nope", { params: {} })
  return check
}

test("fills params, encodes them and joins the base URL", async () => {
  const { fetchFn, seen } = fake(() => json({ id: "a b/c", status: "queued" }))
  const client = createClient(fetchFn, "http://relay.test/")
  const r = await client.request("GET /jobs/:id", { params: { id: "a b/c" } })
  expect(seen[0]?.url).toBe("http://relay.test/jobs/a%20b%2Fc")
  expect(seen[0]?.method).toBe("GET")
  expect(r).toEqual({ ok: true, value: { id: "a b/c", status: "queued" } })
})

test("sends a body as JSON with a content-type, and no body otherwise", async () => {
  const { fetchFn, seen } = fake(() => json({ id: "j9", status: "queued" }))
  const client = createClient(fetchFn, "http://relay.test")
  await client.request("POST /jobs", { params: {}, body: { kind: "build" } })
  await client.request("POST /jobs/:id/cancel", { params: { id: "j9" } })
  expect(seen[0]?.method).toBe("POST")
  expect(seen[0]?.headers.get("content-type")).toBe("application/json")
  expect(await seen[0]?.text()).toBe('{"kind":"build"}')
  expect(seen[1]?.headers.get("content-type")).toBe(null)
  expect(await seen[1]?.text()).toBe("")
})

test("a 404 is a Client error that keeps the body", async () => {
  const client = createClient(fake(() => json({ error: "no such job" }, 404)).fetchFn, "http://relay.test")
  const r = await client.request("GET /jobs/:id", { params: { id: "x" } })
  expect(r).toEqual({ ok: false, error: { _tag: "Client", status: 404, body: { error: "no such job" } } })
})

test("a 4xx body that is not JSON becomes null", async () => {
  const client = createClient(fake(() => new Response("nope", { status: 400 })).fetchFn, "http://relay.test")
  const r = await client.request("GET /jobs/:id", { params: { id: "x" } })
  expect(r).toEqual({ ok: false, error: { _tag: "Client", status: 400, body: null } })
})

test("a 5xx is a Server error", async () => {
  const client = createClient(fake(() => json({ error: "db down" }, 503)).fetchFn, "http://relay.test")
  const r = await client.request("GET /jobs/:id", { params: { id: "x" } })
  expect(r).toEqual({ ok: false, error: { _tag: "Server", status: 503 } })
})

test("a 200 with the wrong shape or no JSON is BadBody", async () => {
  const wrong = createClient(fake(() => json({ id: 7, status: "queued" })).fetchFn, "http://relay.test")
  expect(await wrong.request("GET /jobs/:id", { params: { id: "x" } })).toEqual({
    ok: false,
    error: { _tag: "BadBody", status: 200 },
  })
  const text = createClient(fake(() => new Response("<html>")).fetchFn, "http://relay.test")
  expect(await text.request("GET /jobs/:id", { params: { id: "x" } })).toEqual({
    ok: false,
    error: { _tag: "BadBody", status: 200 },
  })
})

test("a rejected fetch is a Network error, not an exception", async () => {
  const client = createClient(
    async () => {
      throw new TypeError("connection refused")
    },
    "http://relay.test",
  )
  const r = await client.request("GET /jobs/:id", { params: { id: "x" } })
  expect(r).toEqual({ ok: false, error: { _tag: "Network", message: "connection refused" } })
})

test("a request that outlives timeoutMs is a Timeout", async () => {
  const hang = (request: Request) =>
    new Promise<Response>((_, reject) => {
      request.signal.addEventListener("abort", () => reject(request.signal.reason))
      setTimeout(() => reject(new Error("the request was never aborted")), 200)
    })
  const client = createClient(fake(hang).fetchFn, "http://relay.test")
  const r = await client.request("GET /jobs/:id", { params: { id: "x" }, timeoutMs: 20 })
  expect(r).toEqual({ ok: false, error: { _tag: "Timeout", ms: 20 } })
})
