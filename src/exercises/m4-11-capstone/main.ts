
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

export interface Request<P extends string> {
  readonly method: Method
  readonly path: string
  readonly params: PathParams<P>
  readonly body: string
}

export type Handler<P extends string> = (req: Request<P>) => Reply

export interface Router<Keys extends string> {
  get<P extends string>(pattern: P, handler: Handler<P>): Router<Keys | `GET ${P}`>
  post<P extends string>(pattern: P, handler: Handler<P>): Router<Keys | `POST ${P}`>
  readonly routes: readonly Keys[]
  handle(method: Method, path: string, body?: string): Result<Reply, NotFound>
}

interface Entry<Key extends string> {
  readonly key: Key
  readonly method: Method
  readonly run: (path: string, body: string) => Reply | null
}

function entry<K extends string, P extends string>(
  method: Method,
  pattern: P,
  key: K,
  handler: Handler<P>,
): Entry<K> {
  return {
    key,
    method,
    run(path, body) {
      const params = matchRoute(pattern, path)
      return params === null ? null : handler({ method, path, params, body })
    },
  }
}

function build<Keys extends string>(entries: readonly Entry<Keys>[]): Router<Keys> {
  return {
    get<P extends string>(pattern: P, handler: Handler<P>) {
      return build<Keys | `GET ${P}`>([...entries, entry("GET", pattern, `GET ${pattern}`, handler)])
    },
    post<P extends string>(pattern: P, handler: Handler<P>) {
      return build<Keys | `POST ${P}`>([...entries, entry("POST", pattern, `POST ${pattern}`, handler)])
    },
    routes: entries.map((e) => e.key),
    handle(method, path, body = "") {
      for (const e of entries) {
        if (e.method !== method) continue
        const reply = e.run(path, body)
        if (reply !== null) return ok(reply)
      }
      return err({ _tag: "NotFound", method, path })
    },
  }
}

export function createRouter(): Router<never> {
  return build<never>([])
}
