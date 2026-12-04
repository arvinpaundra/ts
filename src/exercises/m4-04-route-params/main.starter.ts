// Relay's HTTP layer routes requests like GET /hooks/:source/:id. Today the handler gets
// `Record<string, string>` and every `params.sorce` typo is a runtime bug. Compute the params
// type from the pattern string, and match real paths against it.
// The starter's types are too wide and `matchRoute` never matches.
//
// Rules:
// - PathParams<P> turns each ":name" segment of P into a string property. It must be a flat
//   object type: PathParams<"/hooks/:source/:id"> is exactly { source: string; id: string },
//   and a path without params gives {}.
// - HandlerName<Tag> is `on` + the tag with its first letter capitalized: "jobFailed" -> "onJobFailed".
//   It distributes over a union of tags.
// - RouteKey<M> is `${M} ${string}`, so "GET /hooks" is a RouteKey and "FETCH /hooks" is not.
//   RouteKey with no argument accepts any Method.
// - routeKey(method, pattern) returns "GET /hooks/:id" typed as exactly `${M} ${P}`.
// - matchRoute(pattern, path) splits both on "/". It returns the params when every literal segment
//   is equal, the segment counts are equal and no ":param" segment is empty. Otherwise null.
//   For matchRoute("/hooks/:source/:id", ...) the result type is PathParams<P> | null.

export type Method = "GET" | "POST" | "PUT" | "DELETE"

type Simplify<T> = { [K in keyof T]: T[K] } & {}
export type PathParams<P extends string> = Simplify<Record<string, string>>

export type HandlerName<Tag extends string> = string

export type RouteKey<M extends Method = Method> = string

export function routeKey<M extends Method, P extends string>(method: M, pattern: P): string {
  return `${method} ${pattern}`
}

export function matchRoute<P extends string>(pattern: P, path: string): PathParams<P> | null
export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  return null
}
