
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
    routes: {
      "/hooks/:source": {
        POST: async (request) => {
          const source = request.params.source
          if (!isSource(source)) return problem(404, "unknown_source")
          const body = await readText(request, options.maxBodyBytes)
          if (!body.ok) return problem(413, "too_large")
          const decoded = parseJson(body.text, webhookBody)
          if (!decoded.ok) return problem(400, "invalid_body", decoded.error)
          for (const item of decoded.value.items) {
            store.set(item.id, { id: item.id, source, attempts: item.attempts })
          }
          return Response.json({ accepted: decoded.value.items.length }, { status: 202 })
        },
      },
      "/jobs/:id": {
        GET: (request) => {
          const job = store.get(request.params.id)
          return job === undefined ? problem(404, "not_found") : Response.json(job)
        },
      },
    },
    fetch: () => problem(404, "not_found"),
    error: () => problem(500, "internal"),
  })
}
