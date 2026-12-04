// Relay's HTTP layer needs a router. Handlers should get `req.params` typed from the path they
// were registered with, the router should know which routes exist, and `handle` should return a
// Result instead of throwing when nothing matches.
// The starter's router is untyped: params are a plain record, `routes` and `post` are missing.
// PathParams, matchRoute, Result and the reply types above createRouter are given and correct.
//
// Rules:
// - createRouter() returns a router with no routes. `.get(pattern, handler)` and
//   `.post(pattern, handler)` each return a NEW router and leave the old one unchanged.
// - In a handler, req.params is PathParams<typeof pattern>. For "/hooks/:source/:id" it is
//   exactly { source: string; id: string }. req also has method, path and body.
// - router.routes lists the registered keys in order, typed as the exact union of
//   "GET /hooks/:source/:id" style literals.
// - router.handle(method, path, body = "") runs the FIRST route whose method is equal and whose
//   pattern matches. It returns ok(reply). If nothing matches it returns
//   err({ _tag: "NotFound", method, path }).
// - A handler's own result is returned as is. handle never throws for an unmatched path.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export type Method = "GET" | "POST"

export interface Reply {
  readonly status: number
  readonly body: string
}

export interface NotFound {
  readonly _tag: "NotFound"
  readonly method: Method
  readonly path: string
}

type Simplify<T> = { [K in keyof T]: T[K] } & {}
type Segments<P extends string> = P extends `${infer Head}/${infer Tail}` ? Head | Segments<Tail> : P
type ParamName<S extends string> = S extends `:${infer Name}` ? Name : never

export type PathParams<P extends string> = Simplify<{ [K in ParamName<Segments<P>>]: string }>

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

export interface Request {
  readonly method: Method
  readonly path: string
  readonly params: Record<string, string>
  readonly body: string
}

export type Handler = (req: Request) => Reply

export interface Router {
  get(pattern: string, handler: Handler): Router
  handle(method: Method, path: string, body?: string): Result<Reply, NotFound>
}

interface Entry {
  readonly method: Method
  readonly pattern: string
  readonly handler: Handler
}

function build(entries: readonly Entry[]): Router {
  return {
    get: (pattern, handler) => build([...entries, { method: "GET", pattern, handler }]),
    handle(method, path, body = "") {
      for (const e of entries) {
        if (e.method !== method) continue
        const params = matchRoute(e.pattern, path)
        if (params !== null) return ok(e.handler({ method, path, params, body }))
      }
      return err({ _tag: "NotFound", method, path })
    },
  }
}

export function createRouter(): Router {
  return build([])
}
