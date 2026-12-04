
export type JobStatus = "queued" | "running" | "done" | "failed"
export interface JobEvent {
  readonly id: number
  readonly jobId: string
  readonly status: JobStatus
}

export type ClientMessage =
  | { readonly type: "subscribe"; readonly jobId: string }
  | { readonly type: "unsubscribe"; readonly jobId: string }

export type ServerMessage =
  | { readonly type: "subscribed"; readonly jobId: string }
  | { readonly type: "unsubscribed"; readonly jobId: string }
  | { readonly type: "event"; readonly event: JobEvent }
  | { readonly type: "error"; readonly reason: "bad_json" | "bad_message" }

export type ParsedClientMessage =
  | { readonly ok: true; readonly value: ClientMessage }
  | { readonly ok: false; readonly reason: "bad_json" | "bad_message" }

export function formatSse(event: JobEvent): string {
  return `id: ${event.id}\nevent: job\ndata: ${JSON.stringify(event)}\n\n`
}

export function parseLastEventId(header: string | null): number {
  if (header === null) return 0
  const id = Number(header)
  return Number.isInteger(id) && id > 0 ? id : 0
}

export function parseClientMessage(data: string | Buffer): ParsedClientMessage {
  if (typeof data !== "string") return { ok: false, reason: "bad_message" }
  let json: unknown
  try {
    json = JSON.parse(data)
  } catch {
    return { ok: false, reason: "bad_json" }
  }
  if (typeof json !== "object" || json === null) return { ok: false, reason: "bad_message" }
  const type: unknown = Reflect.get(json, "type")
  const jobId: unknown = Reflect.get(json, "jobId")
  if (typeof jobId !== "string" || jobId === "") return { ok: false, reason: "bad_message" }
  if (type === "subscribe") return { ok: true, value: { type, jobId } }
  if (type === "unsubscribe") return { ok: true, value: { type, jobId } }
  return { ok: false, reason: "bad_message" }
}

const encoder = new TextEncoder()
const topic = (jobId: string) => `job:${jobId}`

export function startFeed() {
  const history: JobEvent[] = []
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>()

  const server = Bun.serve({
    port: 0,
    routes: {
      "/events": (request) => {
        const lastId = parseLastEventId(request.headers.get("last-event-id"))
        const ref: { controller?: ReadableStreamDefaultController<Uint8Array> } = {}
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            ref.controller = controller
            streams.add(controller)
            controller.enqueue(encoder.encode("retry: 1000\n\n"))
            for (const event of history) {
              if (event.id > lastId) controller.enqueue(encoder.encode(formatSse(event)))
            }
          },
          cancel() {
            if (ref.controller !== undefined) streams.delete(ref.controller)
          },
        })
        return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } })
      },
      "/ws": (request, srv) => (srv.upgrade(request) ? undefined : new Response("upgrade failed", { status: 400 })),
    },
    fetch: () => Response.json({ error: "not_found" }, { status: 404 }),
    websocket: {
      message(ws, data) {
        const send = (message: ServerMessage) => void ws.send(JSON.stringify(message))
        const parsed = parseClientMessage(data)
        if (!parsed.ok) return send({ type: "error", reason: parsed.reason })
        const { type, jobId } = parsed.value
        if (type === "subscribe") ws.subscribe(topic(jobId))
        else ws.unsubscribe(topic(jobId))
        send({ type: type === "subscribe" ? "subscribed" : "unsubscribed", jobId })
      },
    },
  })

  function publish(jobId: string, status: JobStatus): JobEvent {
    const event: JobEvent = { id: history.length + 1, jobId, status }
    history.push(event)
    const frame = encoder.encode(formatSse(event))
    for (const controller of streams) {
      try {
        controller.enqueue(frame)
      } catch {
        streams.delete(controller)
      }
    }
    server.publish(topic(jobId), JSON.stringify({ type: "event", event } satisfies ServerMessage))
    return event
  }

  return { server, publish }
}
