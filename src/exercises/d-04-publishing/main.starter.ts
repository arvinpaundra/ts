// Relay's client SDK is published as @relay/client. Its declarations are emitted with
// `tsc -p tsconfig.build.json`, which turns on isolatedDeclarations (lesson 6 of M5):
// every export must say its type without the compiler reading function bodies.
//
// Rules:
// - Every exported function and constant has an explicit type, so the declaration emit succeeds.
// - Keep the types: createClient returns a RelayClient, defaultTimeoutMs is a number,
//   retryDelays is a readonly array of numbers.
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

export const defaultTimeoutMs = 30 * 1000
export const retryDelays = [100, 200, 400]

function toJob(value: unknown): Job {
  if (typeof value === "object" && value !== null && "id" in value && "kind" in value) {
    const { id, kind } = value
    if (typeof id === "string" && typeof kind === "string") return { id, kind }
  }
  throw new RelayError("malformed job", 502)
}

export function createClient(options: RelayClientOptions) {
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
    enqueue: (kind: string, payload: unknown) => call("POST", "/jobs", JSON.stringify({ kind, payload })),
    get: (id: string) => call("GET", `/jobs/${id}`)
  }
}
