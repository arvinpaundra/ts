import { expect, test } from "bun:test"
import { byteLimit, ndjsonJobs, type Job } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type InputIsText = Expect<Equal<ReturnType<typeof ndjsonJobs>, TransformStream<string, Job>>>
export type LimitIsBytes = Expect<Equal<ReturnType<typeof byteLimit>, TransformStream<Uint8Array, Uint8Array>>>

const readableOf = <T>(chunks: readonly T[]): ReadableStream<T> =>
  new ReadableStream<T>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })

async function collect<T>(stream: ReadableStream<T>): Promise<{ items: T[]; error: unknown }> {
  const items: T[] = []
  const reader = stream.getReader()
  try {
    for (;;) {
      const r = await reader.read()
      if (r.done) return { items, error: undefined }
      items.push(r.value)
    }
  } catch (error) {
    return { items, error }
  }
}

const job = (id: string, queuedAt = 1): string => JSON.stringify({ id, status: "queued", queuedAt })
const parse = (chunks: string[]) => collect(readableOf(chunks).pipeThrough(ndjsonJobs()))
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

test("one job per line", async () => {
  const { items, error } = await parse([`${job("j1")}\n${job("j2", 2)}\n`])
  expect(error).toBe(undefined)
  expect(items).toEqual([
    { id: "j1", status: "queued", queuedAt: 1 },
    { id: "j2", status: "queued", queuedAt: 2 },
  ])
})
test("a line split across chunks is joined", async () => {
  const text = `${job("j1")}\n${job("j2")}\n`
  const { items } = await parse([text.slice(0, 10), text.slice(10, 50), text.slice(50)])
  expect(items.map((j) => j.id)).toEqual(["j1", "j2"])
})
test("the last line may have no newline", async () => {
  const { items } = await parse([`${job("j1")}\n`, job("j2")])
  expect(items.map((j) => j.id)).toEqual(["j1", "j2"])
})
test("blank lines and CRLF are tolerated", async () => {
  const { items, error } = await parse([`${job("j1")}\r\n\r\n`, `\n${job("j2")}\r\n`])
  expect(error).toBe(undefined)
  expect(items.map((j) => j.id)).toEqual(["j1", "j2"])
})
test("invalid JSON errors the stream with the line number, after the good jobs", async () => {
  const { items, error } = await parse([`${job("j1")}\n\n{"id": \n${job("j3")}\n`])
  expect(items.map((j) => j.id)).toEqual(["j1"])
  expect(message(error)).toBe("line 3: invalid JSON")
})
test("JSON that is not a job is rejected", async () => {
  const { error } = await parse([`${job("j1")}\n{"id":"j2","status":"paused","queuedAt":1}\n`])
  expect(message(error)).toBe("line 2: not a job")
  const bad = await parse(["42\n"])
  expect(message(bad.error)).toBe("line 1: not a job")
})
test("works behind TextDecoderStream, even when a character's bytes are split", async () => {
  const bytes = new TextEncoder().encode(`${job("café")}\n`)
  const cut = bytes.indexOf(0xc3) + 1
  const stream = readableOf([bytes.slice(0, cut), bytes.slice(cut)])
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(ndjsonJobs())
  const { items, error } = await collect(stream)
  expect(error).toBe(undefined)
  expect(items.map((j) => j.id)).toEqual(["café"])
})

const bytesOf = (...sizes: number[]) => sizes.map((n) => new Uint8Array(n))

test("byteLimit passes a body that is exactly at the cap", async () => {
  const { items, error } = await collect(readableOf(bytesOf(4, 6)).pipeThrough(byteLimit(10)))
  expect(error).toBe(undefined)
  expect(items.map((c) => c.byteLength)).toEqual([4, 6])
})
test("byteLimit errors on the chunk that crosses the cap and does not pass it on", async () => {
  const { items, error } = await collect(readableOf(bytesOf(4, 4, 4, 4)).pipeThrough(byteLimit(10)))
  expect(items.map((c) => c.byteLength)).toEqual([4, 4])
  expect(message(error)).toBe("body too large: limit is 10 bytes")
})
