// Relay's dashboard talks to the Relay API with `fetch`, and every call site repeats the same
// mistakes: it reads the body of a 404 as if it were a Job, it forgets the timeout, and it lets a
// network error escape as an exception. Build one client that does all three right.
//
// Rules:
// - `createClient(fetchFn, baseUrl)` returns `{ request }`. `request(key, opts)` never throws: it
//   returns `{ ok: true, value }` or `{ ok: false, error }` with a ClientError.
// - `key` is "METHOD /path" from the Api table. `opts.params` is typed from the path: PathParams
//   of "/jobs/:id" is { id: string }. Fill each ":name" with encodeURIComponent(value).
// - The URL is baseUrl (without a trailing "/") plus the filled path.
// - A body is sent as JSON with the header content-type: application/json. With no body, send none.
// - Every request gets a signal that aborts after `opts.timeoutMs` (default 5000).
// - A 2xx response: read the JSON as `unknown`, run it through the endpoint's parser from
//   `parsers`. A body that is not JSON, or that the parser rejects (null), is { _tag: "BadBody", status }.
// - A 4xx response is { _tag: "Client", status, body } where body is the parsed JSON, or null when
//   the body is not JSON. Any other non-2xx status is { _tag: "Server", status }.
// - fetchFn rejecting is { _tag: "Timeout", ms } when the timeout signal fired, otherwise
//   { _tag: "Network", message } with the error's message.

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

export function createClient(fetchFn: FetchFn, baseUrl: string) {
  async function request<K extends ApiKey>(key: K, opts: RequestOpts<K>): Promise<Result<Api[K]["result"], ClientError>> {
    const path = key.split(" ")[1] ?? ""
    const res = await fetchFn(new Request(baseUrl + path))
    const json: Api[K]["result"] = await res.json()
    return { ok: true, value: json }
  }
  return { request }
}
