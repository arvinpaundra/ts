export type RelayEvent =
  | { kind: "job.queued"; id: string; payload: { source: string } }
  | { kind: "job.done"; id: string; durationMs: number }
  | { kind: "job.failed"; id: string; error: string; attempts: number }
  | { kind: "ping" }

export function summarize(event: RelayEvent): string {
  const isFailed = event.kind === "job.failed"
  const isDone = event.kind === "job.done"
  if (isFailed) return `${event.id} failed: ${event.error} after ${event.attempts}`
  if (isDone) return `${event.id} done in ${event.durationMs}ms`
  if (event.kind === "ping") return "ping"
  return `${event.id} queued from ${event.payload.source}`
}

export function present(events: readonly (RelayEvent | undefined)[]): RelayEvent[] {
  return events.filter((event) => event !== undefined)
}

export function lastFailure(events: readonly RelayEvent[]): string | undefined {
  let found: string | undefined = undefined
  for (const event of events) {
    if (event.kind === "job.failed") found = event.error
  }
  return found
}

function fail(message: string): never {
  throw new Error(message)
}

export function idOf(event: RelayEvent): string {
  if (event.kind === "ping") fail("ping has no id")
  return event.id
}

export function readPayload(raw: unknown): { id: string } | undefined {
  if (typeof raw === "object" && raw !== null && "id" in raw && typeof raw.id === "string") {
    return { id: raw.id }
  }
  return undefined
}

export function failedAttempts(event: RelayEvent): number {
  const { kind } = event
  if (kind === "job.failed") return event.attempts
  return 0
}
