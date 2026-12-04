export interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "failed" | "succeeded"
  readonly queuedAt: number
}

const statuses: readonly unknown[] = ["queued", "running", "failed", "succeeded"]

function isJob(x: unknown): x is Job {
  if (typeof x !== "object" || x === null) return false
  const o: { id?: unknown; status?: unknown; queuedAt?: unknown } = x
  return typeof o.id === "string" && statuses.includes(o.status) && typeof o.queuedAt === "number"
}

export function ndjsonJobs(): TransformStream<string, Job> {
  let pending = ""
  let lineNo = 0
  const emit = (line: string, controller: TransformStreamDefaultController<Job>): void => {
    lineNo++
    const text = line.endsWith("\r") ? line.slice(0, -1) : line
    if (text.trim() === "") return
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error(`line ${lineNo}: invalid JSON`)
    }
    if (!isJob(data)) throw new Error(`line ${lineNo}: not a job`)
    controller.enqueue(data)
  }
  return new TransformStream<string, Job>({
    transform(chunk, controller) {
      const lines = (pending + chunk).split("\n")
      pending = lines.pop() ?? ""
      for (const line of lines) emit(line, controller)
    },
    flush(controller) {
      emit(pending, controller)
    },
  })
}

export function byteLimit(maxBytes: number): TransformStream<Uint8Array, Uint8Array> {
  let seen = 0
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength
      if (seen > maxBytes) throw new Error(`body too large: limit is ${maxBytes} bytes`)
      controller.enqueue(chunk)
    },
  })
}
