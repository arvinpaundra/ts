// Relay's dashboard wants live job status. Two transports, one feed of events:
// - GET /events is server-sent events (SSE): a plain HTTP response that never ends. A browser
//   `EventSource` reconnects by itself and sends the id of the last event it saw.
// - GET /ws is a WebSocket where the client subscribes to and unsubscribes from single jobs.
// The starter has wrong framing, ignores Last-Event-ID and has no WebSocket at all.
//
// Rules:
// - formatSse(event) is one SSE frame: "id: <id>\nevent: job\ndata: <JSON of the event>\n\n".
//   The blank line at the end is what ends a frame.
// - parseLastEventId(header) returns the number in the header, or 0 when it is null, not an integer,
//   or negative.
// - parseClientMessage(data) accepts text only. Invalid JSON: { ok: false, reason: "bad_json" }.
//   Binary data, or JSON that is not { type: "subscribe" | "unsubscribe", jobId: <non-empty string> }:
//   { ok: false, reason: "bad_message" }. Otherwise { ok: true, value }.
// - startFeed() starts Bun.serve on port 0 and returns { server, publish }. publish(jobId, status)
//   gives the event the next id (1, 2, 3, ...), keeps it in a history and sends it to everyone who is
//   listening, then returns the event.
// - SSE: GET /events answers with content-type text/event-stream and cache-control no-store. It
//   first replays the history events with an id greater than Last-Event-ID, then streams new ones.
//   The very first thing written is the frame "retry: 1000\n\n" (reconnect after 1 s). It also makes
//   Bun send the response headers at once: with an empty body, fetch() would wait for the first event.
//   When the client goes away the stream is forgotten (no writes to a cancelled stream).
// - WebSocket: GET /ws upgrades (400 if the upgrade fails). The client sends ClientMessages and gets
//   ServerMessages as JSON text: subscribe -> { type: "subscribed", jobId }, unsubscribe ->
//   { type: "unsubscribed", jobId }, a bad frame -> { type: "error", reason }. The socket stays open
//   after a bad frame. Subscribed clients receive { type: "event", event } for that job only, using
//   Bun's topics (ws.subscribe, server.publish) with the topic `job:${jobId}`.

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
  return `id: ${event.id}\ndata: ${JSON.stringify(event)}\n`
}

export function parseLastEventId(header: string | null): number {
  return Number(header)
}

export function parseClientMessage(data: string | Buffer): ParsedClientMessage {
  return { ok: true, value: { type: "subscribe", jobId: String(data) } }
}

export function startFeed() {
  const history: JobEvent[] = []
  const server = Bun.serve({
    port: 0,
    fetch: () => new Response(history.map(formatSse).join(""), { headers: { "content-type": "text/plain" } }),
  })
  function publish(jobId: string, status: JobStatus): JobEvent {
    const event: JobEvent = { id: history.length + 1, jobId, status }
    history.push(event)
    return event
  }
  return { server, publish }
}
