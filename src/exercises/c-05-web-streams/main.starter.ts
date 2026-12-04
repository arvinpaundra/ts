// Relay accepts webhook bodies that are NDJSON (one job per line) and can be huge. Reading the whole
// body into memory before parsing is how a single request takes the server down. Parse it as it
// arrives, and refuse bodies over a size cap.
//
// Rules:
// - ndjsonJobs() is a TransformStream from text chunks to Job. A chunk may end in the middle of a
//   line, so keep the unfinished tail until the next chunk. A last line without "\n" is parsed when
//   the stream ends.
// - Skip blank lines and strip a trailing "\r" (CRLF). Line numbers start at 1 and count blank lines.
// - A line that is not valid JSON errors the stream with Error("line N: invalid JSON"). Valid JSON
//   that is not a Job (id string, status one of the four, queuedAt number) errors it with
//   Error("line N: not a job"). Jobs before the bad line are still delivered.
// - byteLimit(maxBytes) passes chunks through unchanged while the running total is at most
//   maxBytes. The chunk that takes the total over errors the stream with
//   Error("body too large: limit is <maxBytes> bytes") and is not passed on.

export interface Job {
  readonly id: string
  readonly status: "queued" | "running" | "failed" | "succeeded"
  readonly queuedAt: number
}

export function ndjsonJobs(): TransformStream<string, Job> {
  return new TransformStream<string, Job>({
    transform(chunk, controller) {
      controller.enqueue(JSON.parse(chunk))
    },
  })
}

export function byteLimit(maxBytes: number): TransformStream<Uint8Array, Uint8Array> {
  return new TransformStream<Uint8Array, Uint8Array>()
}
