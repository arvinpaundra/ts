// Relay's HTTP API, built on Bun.serve. Today it is one `fetch` function with an if-chain: it
// crashes on a bad body, answers errors with plain text and never limits the body size. Move it to
// `routes`, decode bodies with decode.ts (lesson 2's kit) and answer every error with JSON.
// The starter accepts everything and answers 200.
//
// Rules:
// - startApi(store, { maxBodyBytes }) starts Bun.serve on port 0 (the OS picks a free port) and
//   returns the server. Tests read `server.url` and stop it with `server.stop(true)`.
// - POST /hooks/:source. The source must be "ci" or "cron", else 404 { error: "unknown_source" }.
// - The body is read with readText(request, maxBodyBytes). Too large: 413 { error: "too_large" }.
// - The text is JSON.parse'd, then decoded with webhookBody and the root path "body". Invalid JSON or
//   a decode failure: 400 { error: "invalid_body", detail: <the message> }, e.g.
//   detail "body.items[2].id: expected string". Invalid JSON has the detail "body: not valid JSON".
// - A valid body stores one Job per item with store.set(id, { id, source, attempts }) and answers
//   202 { accepted: <item count> }.
// - GET /jobs/:id answers 200 with the Job, or 404 { error: "not_found" }.
// - Anything else (unknown path, wrong method) answers 404 { error: "not_found" }, as JSON.
// - If a handler throws, answer 500 { error: "internal" }, as JSON. Never leak the message.
// - Every response has the content-type application/json.

import { parseJson, readText, webhookBody } from "./decode.ts"

export type Source = "ci" | "cron"
export interface Job {
  readonly id: string
  readonly source: Source
  readonly attempts: number
}
export interface JobStore {
  get(id: string): Job | undefined
  set(id: string, job: Job): void
}

const isSource = (value: string): value is Source => value === "ci" || value === "cron"

const problem = (status: number, error: string, detail?: string): Response =>
  Response.json(detail === undefined ? { error } : { error, detail }, { status })

export function startApi(store: JobStore, options: { readonly maxBodyBytes: number }): Bun.Server<undefined> {
  return Bun.serve({
    port: 0,
    fetch: async (request) => {
      const url = new URL(request.url)
      const body: unknown = await request.json()
      return new Response(`${request.method} ${url.pathname} ${JSON.stringify(body)}`)
    },
  })
}
