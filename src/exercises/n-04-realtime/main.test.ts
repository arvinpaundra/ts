import { afterEach, expect, test } from "bun:test"
import { formatSse, parseClientMessage, parseLastEventId, startFeed, type ServerMessage } from "./main.ts"

const cleanup: Array<() => unknown> = []
afterEach(async () => {
  for (const fn of cleanup.splice(0)) await fn()
})

function start() {
  const feed = startFeed()
  cleanup.push(() => feed.server.stop(true))
  return feed
}

async function openSse(url: URL | string, lastEventId?: string) {
  const res = await fetch(new URL("/events", url), lastEventId === undefined ? {} : { headers: { "last-event-id": lastEventId } })
  if (res.body === null) throw new Error("no body")
  const reader = res.body.getReader()
  cleanup.push(() => reader.cancel())
  const decoder = new TextDecoder()
  let buffer = ""
  async function next(): Promise<string> {
    for (;;) {
      const end = buffer.indexOf("\n\n")
      if (end >= 0) {
        const frame = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        return frame
      }
      const { done, value } = await reader.read()
      if (done) throw new Error("stream ended")
      buffer += decoder.decode(value, { stream: true })
    }
  }
  expect(await next()).toBe("retry: 1000")
  return { res, next, leave: () => reader.cancel() }
}

async function openSocket(url: URL) {
  const ws = new WebSocket(new URL("/ws", url).href.replace("http", "ws"))
  const inbox: string[] = []
  const waiting: Array<(message: string) => void> = []
  ws.onmessage = (e) => {
    const text = String(e.data)
    const waiter = waiting.shift()
    if (waiter === undefined) inbox.push(text)
    else waiter(text)
  }
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = () => reject(new Error("socket error"))
  })
  cleanup.push(() => ws.close())
  const next = (): Promise<ServerMessage> =>
    new Promise<string>((resolve) => {
      const ready = inbox.shift()
      if (ready === undefined) waiting.push(resolve)
      else resolve(ready)
    }).then((text) => JSON.parse(text))
  return { send: (data: string | Uint8Array<ArrayBuffer>) => ws.send(data), next }
}

test("formatSse is one complete frame", () => {
  expect(formatSse({ id: 3, jobId: "j1", status: "done" })).toBe(
    'id: 3\nevent: job\ndata: {"id":3,"jobId":"j1","status":"done"}\n\n',
  )
})

test("parseLastEventId falls back to 0 for anything that is not a positive integer", () => {
  expect(parseLastEventId("12")).toBe(12)
  expect(parseLastEventId(null)).toBe(0)
  expect(parseLastEventId("abc")).toBe(0)
  expect(parseLastEventId("-4")).toBe(0)
  expect(parseLastEventId("1.5")).toBe(0)
})

test("parseClientMessage separates bad JSON from a bad message", () => {
  expect(parseClientMessage('{"type":"subscribe","jobId":"j1"}')).toEqual({ ok: true, value: { type: "subscribe", jobId: "j1" } })
  expect(parseClientMessage('{"type":"unsubscribe","jobId":"j1"}')).toEqual({ ok: true, value: { type: "unsubscribe", jobId: "j1" } })
  expect(parseClientMessage("{oops")).toEqual({ ok: false, reason: "bad_json" })
  expect(parseClientMessage('{"type":"subscribe"}')).toEqual({ ok: false, reason: "bad_message" })
  expect(parseClientMessage('{"type":"subscribe","jobId":""}')).toEqual({ ok: false, reason: "bad_message" })
  expect(parseClientMessage('{"type":"delete","jobId":"j1"}')).toEqual({ ok: false, reason: "bad_message" })
  expect(parseClientMessage("[1]")).toEqual({ ok: false, reason: "bad_message" })
  expect(parseClientMessage(Buffer.from("{}"))).toEqual({ ok: false, reason: "bad_message" })
})

test("SSE answers with the event-stream headers", async () => {
  const feed = start()
  const { res } = await openSse(feed.server.url)
  expect(res.headers.get("content-type")).toContain("text/event-stream")
  expect(res.headers.get("cache-control")).toBe("no-store")
})

test("SSE streams events published after the client connected", async () => {
  const feed = start()
  const sse = await openSse(feed.server.url)
  feed.publish("j1", "queued")
  feed.publish("j1", "running")
  expect(await sse.next()).toBe('id: 1\nevent: job\ndata: {"id":1,"jobId":"j1","status":"queued"}')
  expect(await sse.next()).toBe('id: 2\nevent: job\ndata: {"id":2,"jobId":"j1","status":"running"}')
})

test("SSE replays what the client missed after Last-Event-ID", async () => {
  const feed = start()
  feed.publish("j1", "queued")
  feed.publish("j1", "running")
  feed.publish("j1", "done")
  const sse = await openSse(feed.server.url, "2")
  expect(await sse.next()).toBe('id: 3\nevent: job\ndata: {"id":3,"jobId":"j1","status":"done"}')
  feed.publish("j2", "queued")
  expect(await sse.next()).toBe('id: 4\nevent: job\ndata: {"id":4,"jobId":"j2","status":"queued"}')
})

test("publishing after a client left does not throw", async () => {
  const feed = start()
  const sse = await openSse(feed.server.url)
  feed.publish("j1", "queued")
  await sse.next()
  await sse.leave()
  await Bun.sleep(20)
  expect(feed.publish("j1", "running").id).toBe(2)
})

test("a WebSocket client gets events only for the jobs it subscribed to", async () => {
  const feed = start()
  const socket = await openSocket(feed.server.url)
  socket.send('{"type":"subscribe","jobId":"j1"}')
  expect(await socket.next()).toEqual({ type: "subscribed", jobId: "j1" })
  feed.publish("j2", "queued")
  feed.publish("j1", "running")
  expect(await socket.next()).toEqual({ type: "event", event: { id: 2, jobId: "j1", status: "running" } })
})

test("unsubscribe stops the events for that job", async () => {
  const feed = start()
  const socket = await openSocket(feed.server.url)
  socket.send('{"type":"subscribe","jobId":"j1"}')
  await socket.next()
  socket.send('{"type":"unsubscribe","jobId":"j1"}')
  expect(await socket.next()).toEqual({ type: "unsubscribed", jobId: "j1" })
  feed.publish("j1", "done")
  socket.send('{"type":"subscribe","jobId":"j2"}')
  expect(await socket.next()).toEqual({ type: "subscribed", jobId: "j2" })
})

test("bad frames get an error reply and the socket stays open", async () => {
  const feed = start()
  const socket = await openSocket(feed.server.url)
  socket.send("{oops")
  expect(await socket.next()).toEqual({ type: "error", reason: "bad_json" })
  socket.send('{"type":"subscribe"}')
  expect(await socket.next()).toEqual({ type: "error", reason: "bad_message" })
  socket.send(new Uint8Array([1, 2, 3]))
  expect(await socket.next()).toEqual({ type: "error", reason: "bad_message" })
  socket.send('{"type":"subscribe","jobId":"j1"}')
  expect(await socket.next()).toEqual({ type: "subscribed", jobId: "j1" })
})
