import { expect, test } from "bun:test"
import { createRouter, type NotFound, type Reply, type Result } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const text = (status: number, body: string): Reply => ({ status, body })

export function typeChecks() {
  const router = createRouter()
    .get("/hooks/:source/:id", (req) => {
      type Params = Expect<Equal<typeof req.params, { source: string; id: string }>>
      const check: Params = true
      return text(200, `${req.params.source}/${req.params.id}${check ? "" : "!"}`)
    })
    .post("/jobs/:jobId/retry", (req) => {
      type Params = Expect<Equal<typeof req.params, { jobId: string }>>
      const check: Params = true
      return text(202, `${req.params.jobId}${check ? "" : "!"}`)
    })
    .get("/health", (req) => {
      type Params = Expect<Equal<typeof req.params, {}>>
      const check: Params = true
      return text(check ? 200 : 500, "ok")
    })

  type Keys = Expect<
    Equal<(typeof router.routes)[number], "GET /hooks/:source/:id" | "POST /jobs/:jobId/retry" | "GET /health">
  >
  const keys: Keys = true
  const handled = router.handle("GET", "/health")
  type Handled = Expect<Equal<typeof handled, Result<Reply, NotFound>>>
  const h: Handled = true
  return [keys, h]
}
export function misuse() {
  createRouter().get("/hooks/:source/:id", (req) => {
    // @ts-expect-error: "sorce" is not a param of this pattern
    return text(200, req.params.sorce)
  })
  createRouter().post("/jobs", (req) => {
    // @ts-expect-error: a path without params has no params
    return text(200, req.params.id)
  })
  // @ts-expect-error: only GET and POST are methods
  createRouter().handle("PUT", "/x")
  // @ts-expect-error: the handler must return a Reply
  createRouter().get("/x", () => "ok")
}

const build = () =>
  createRouter()
    .get("/hooks/:source/:id", (req) => text(200, `hook ${req.params.source} ${req.params.id}`))
    .post("/hooks/:source/:id", (req) => text(201, `stored ${req.params.id} ${req.body}`))
    .get("/health", () => text(200, "ok"))
    .get("/hooks/:other/:name", () => text(200, "shadowed"))

test("a matching GET runs its handler with typed params", () => {
  expect(build().handle("GET", "/hooks/github/42")).toEqual({ ok: true, value: text(200, "hook github 42") })
  expect(build().handle("GET", "/health")).toEqual({ ok: true, value: text(200, "ok") })
})

test("the method must match, and a POST gets the body", () => {
  expect(build().handle("POST", "/hooks/github/42", "payload")).toEqual({
    ok: true,
    value: text(201, "stored 42 payload"),
  })
  expect(build().handle("POST", "/health")).toEqual({
    ok: false,
    error: { _tag: "NotFound", method: "POST", path: "/health" },
  })
})

test("an unknown path is a NotFound value, not an exception", () => {
  expect(build().handle("GET", "/nope")).toEqual({
    ok: false,
    error: { _tag: "NotFound", method: "GET", path: "/nope" },
  })
  expect(build().handle("GET", "/hooks/github")).toEqual({
    ok: false,
    error: { _tag: "NotFound", method: "GET", path: "/hooks/github" },
  })
})

test("the first matching route wins", () => {
  const result = build().handle("GET", "/hooks/a/b")
  expect(result.ok && result.value.body).toBe("hook a b")
})

test("routes lists the registered keys in order", () => {
  expect(build().routes).toEqual([
    "GET /hooks/:source/:id",
    "POST /hooks/:source/:id",
    "GET /health",
    "GET /hooks/:other/:name",
  ])
})

test("adding a route returns a new router", () => {
  const base = createRouter().get("/health", () => text(200, "ok"))
  const more = base.post("/jobs", () => text(202, "queued"))
  expect(base.routes).toEqual(["GET /health"])
  expect(more.routes).toEqual(["GET /health", "POST /jobs"])
  expect(base.handle("POST", "/jobs").ok).toBe(false)
  expect(more.handle("POST", "/jobs").ok).toBe(true)
})
