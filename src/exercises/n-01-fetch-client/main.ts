
export interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "done" | "failed"
}

export type Result<A, E> = { readonly ok: true; readonly value: A } | { readonly ok: false; readonly error: E }

export type ClientError =
  | { readonly _tag: "Network"; readonly message: string }
  | { readonly _tag: "Timeout"; readonly ms: number }
  | { readonly _tag: "Client"; readonly status: number; readonly body: unknown }
  | { readonly _tag: "Server"; readonly status: number }
  | { readonly _tag: "BadBody"; readonly status: number }

export type FetchFn = (request: Request) => Promise<Response>

export interface Api {
  "GET /jobs/:id": { body: undefined; result: Job }
  "POST /jobs": { body: { kind: string }; result: Job }
  "POST /jobs/:id/cancel": { body: undefined; result: Job }
}
export type ApiKey = keyof Api

type Simplify<T> = { [K in keyof T]: T[K] } & {}
type Segments<P extends string> = P extends `${infer Head}/${infer Tail}` ? Head | Segments<Tail> : P
type ParamName<S extends string> = S extends `:${infer Name}` ? Name : never
export type PathParams<P extends string> = Simplify<{ [K in ParamName<Segments<P>>]: string }>
type PathOf<K extends string> = K extends `${string} ${infer P}` ? P : never

export type RequestOpts<K extends ApiKey> = {
  readonly params: PathParams<PathOf<K>>
  readonly timeoutMs?: number
} & (Api[K]["body"] extends undefined ? { readonly body?: undefined } : { readonly body: Api[K]["body"] })

function parseJob(value: unknown): Job | null {
  if (typeof value !== "object" || value === null) return null
  const id: unknown = Reflect.get(value, "id")
  const status: unknown = Reflect.get(value, "status")
  if (typeof id !== "string") return null
  if (status !== "queued" && status !== "running" && status !== "done" && status !== "failed") return null
  return { id, status }
}

export const parsers: { readonly [K in ApiKey]: (value: unknown) => Api[K]["result"] | null } = {
  "GET /jobs/:id": parseJob,
  "POST /jobs": parseJob,
  "POST /jobs/:id/cancel": parseJob,
}

async function readJson(res: Response): Promise<{ readonly ok: true; readonly json: unknown } | { readonly ok: false }> {
  try {
    return { ok: true, json: await res.json() }
  } catch {
    return { ok: false }
  }
}

export function createClient(fetchFn: FetchFn, baseUrl: string) {
  const root = baseUrl.replace(/\/+$/, "")

  function request<K extends ApiKey>(key: K, opts: RequestOpts<K>): Promise<Result<Api[K]["result"], ClientError>>
  async function request(
    key: ApiKey,
    opts: { readonly params: Readonly<Record<string, string>>; readonly body?: unknown; readonly timeoutMs?: number },
  ): Promise<Result<unknown, ClientError>> {
    const space = key.indexOf(" ")
    const method = key.slice(0, space)
    const path = key
      .slice(space + 1)
      .replace(/:([A-Za-z]+)/g, (_, name: string) => encodeURIComponent(opts.params[name] ?? ""))
    const timeoutMs = opts.timeoutMs ?? 5000
    const signal = AbortSignal.timeout(timeoutMs)
    const headers = new Headers()
    let body: string | undefined
    if (opts.body !== undefined) {
      headers.set("content-type", "application/json")
      body = JSON.stringify(opts.body)
    }

    let res: Response
    try {
      res = await fetchFn(new Request(root + path, { method, headers, signal, ...(body === undefined ? {} : { body }) }))
    } catch (error) {
      if (signal.aborted) return { ok: false, error: { _tag: "Timeout", ms: timeoutMs } }
      return { ok: false, error: { _tag: "Network", message: error instanceof Error ? error.message : String(error) } }
    }

    const parsed = await readJson(res)
    if (res.ok) {
      if (!parsed.ok) return { ok: false, error: { _tag: "BadBody", status: res.status } }
      const value = parsers[key](parsed.json)
      return value === null ? { ok: false, error: { _tag: "BadBody", status: res.status } } : { ok: true, value }
    }
    if (res.status >= 400 && res.status < 500) {
      return { ok: false, error: { _tag: "Client", status: res.status, body: parsed.ok ? parsed.json : null } }
    }
    return { ok: false, error: { _tag: "Server", status: res.status } }
  }

  return { request }
}
