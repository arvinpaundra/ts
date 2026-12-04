import { expect, test } from "bun:test"
import { matchRoute, routeKey, type HandlerName, type PathParams, type RouteKey } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type TwoParams = Expect<Equal<PathParams<"/hooks/:source/:id">, { source: string; id: string }>>
export type OneParam = Expect<Equal<PathParams<"/jobs/:jobId/retry">, { jobId: string }>>
export type NoParams = Expect<Equal<PathParams<"/health">, {}>>
export type Root = Expect<Equal<PathParams<"/">, {}>>
export type Handler = Expect<Equal<HandlerName<"jobFailed">, "onJobFailed">>
export type HandlerUnion = Expect<
  Equal<HandlerName<"jobQueued" | "jobSucceeded">, "onJobQueued" | "onJobSucceeded">
>
export type KeyGet = Expect<Equal<RouteKey<"GET">, `GET ${string}`>>
export type KeyAny = Expect<Equal<RouteKey, `GET ${string}` | `POST ${string}` | `PUT ${string}` | `DELETE ${string}`>>

export function typeChecks() {
  const params = matchRoute("/hooks/:source/:id", "/hooks/github/42")
  type Result = Expect<Equal<typeof params, { source: string; id: string } | null>>
  const result: Result = true
  const key = routeKey("POST", "/jobs/:id")
  type Key = Expect<Equal<typeof key, "POST /jobs/:id">>
  const keyCheck: Key = true
  return [result, keyCheck]
}
export function misuse() {
  const params = matchRoute("/hooks/:source/:id", "/hooks/github/42")
  // @ts-expect-error: "sorce" is not a param of this pattern
  params?.sorce
  // @ts-expect-error: FETCH is not a Method
  const bad: RouteKey = "FETCH /hooks"
  // @ts-expect-error: the key must start with a method
  const bare: RouteKey = "/hooks"
  // @ts-expect-error: only Methods are allowed
  routeKey("FETCH", "/hooks")
  return [bad, bare]
}

test("matchRoute returns the params of a matching path", () => {
  expect(matchRoute("/hooks/:source/:id", "/hooks/github/42")).toEqual({ source: "github", id: "42" })
  expect(matchRoute("/health", "/health")).toEqual({})
})

test("matchRoute returns null for other shapes", () => {
  expect(matchRoute("/hooks/:source/:id", "/hooks/github")).toBe(null)
  expect(matchRoute("/hooks/:source/:id", "/hooks/github/42/extra")).toBe(null)
  expect(matchRoute("/hooks/:source/:id", "/jobs/github/42")).toBe(null)
})

test("matchRoute rejects an empty param", () => {
  expect(matchRoute("/hooks/:source/:id", "/hooks//42")).toBe(null)
})

test("routeKey joins method and pattern", () => {
  expect(routeKey("GET", "/hooks/:id")).toBe("GET /hooks/:id")
  expect(routeKey("DELETE", "/jobs")).toBe("DELETE /jobs")
})
