
export type Method = "GET" | "POST" | "PUT" | "DELETE"

type Simplify<T> = { [K in keyof T]: T[K] } & {}

type Segments<P extends string> = P extends `${infer Head}/${infer Tail}` ? Head | Segments<Tail> : P
type ParamName<S extends string> = S extends `:${infer Name}` ? Name : never

export type PathParams<P extends string> = Simplify<{ [K in ParamName<Segments<P>>]: string }>

export type HandlerName<Tag extends string> = `on${Capitalize<Tag>}`

export type RouteKey<M extends Method = Method> = `${M} ${string}`

export function routeKey<M extends Method, P extends string>(method: M, pattern: P): `${M} ${P}` {
  return `${method} ${pattern}`
}

export function matchRoute<P extends string>(pattern: P, path: string): PathParams<P> | null
export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split("/")
  const got = path.split("/")
  if (want.length !== got.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < want.length; i++) {
    const w = want[i]
    const g = got[i]
    if (w === undefined || g === undefined) return null
    if (w.startsWith(":")) {
      if (g === "") return null
      params[w.slice(1)] = g
    } else if (w !== g) {
      return null
    }
  }
  return params
}
