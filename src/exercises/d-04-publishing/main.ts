import { RelayError } from "./errors.ts"

export { RelayError } from "./errors.ts"

export interface Job {
  readonly id: string
  readonly kind: string
}

export interface FetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string }
) => Promise<FetchResponse>

export interface RelayClientOptions {
  readonly baseUrl: string
  readonly token: string
  readonly fetch: FetchLike
}

export interface RelayClient {
  enqueue(kind: string, payload: unknown): Promise<Job>
  get(id: string): Promise<Job>
}

export const defaultTimeoutMs: number = 30 * 1000
export const retryDelays: readonly number[] = [100, 200, 400]

function toJob(value: unknown): Job {
  if (typeof value === "object" && value !== null && "id" in value && "kind" in value) {
    const { id, kind } = value
    if (typeof id === "string" && typeof kind === "string") return { id, kind }
  }
  throw new RelayError("malformed job", 502)
}

export function createClient(options: RelayClientOptions): RelayClient {
  async function call(method: string, path: string, body?: string): Promise<Job> {
    const res = await options.fetch(options.baseUrl + path, {
      method,
      headers: { authorization: `Bearer ${options.token}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body })
    })
    if (!res.ok) throw new RelayError(`relay answered ${res.status}`, res.status)
    return toJob(await res.json())
  }

  return {
    enqueue: (kind, payload) => call("POST", "/jobs", JSON.stringify({ kind, payload })),
    get: (id) => call("GET", `/jobs/${id}`)
  }
}
