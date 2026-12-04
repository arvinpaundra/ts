// Relay's event code was written with `as` casts and `!` to get past the checker, and the casts
// were removed to show what the checker actually sees: every function below has a type error.
// Restructure the CONTROL FLOW so each one type-checks with no `as`, no `!` and no `any`.
//
// Rules:
// - summarize uses two aliased conditions (isFailed, isDone). Aliases only narrow when the
//   variable is a `const` (or a parameter that is never reassigned).
// - present drops the undefined entries and returns RelayEvent[]. Write the filter callback so the
//   compiler infers a type predicate for it.
// - lastFailure returns the error of the LAST job.failed event, or undefined.
// - idOf throws an Error("ping has no id") for a ping and returns the id otherwise. The throwing
//   helper must be usable by the compiler as an unreachable end of the branch.
// - readPayload accepts unknown input and returns { id } only when raw is an object with a
//   string id. Narrow with typeof, null check and `in`.
// - failedAttempts reads kind through a destructured variable and returns attempts for a failure,
//   0 for everything else.

export type RelayEvent =
  | { kind: "job.queued"; id: string; payload: { source: string } }
  | { kind: "job.done"; id: string; durationMs: number }
  | { kind: "job.failed"; id: string; error: string; attempts: number }
  | { kind: "ping" }

export function summarize(event: RelayEvent): string {
  let isFailed = event.kind === "job.failed"
  let isDone = event.kind === "job.done"
  if (isFailed) return `${event.id} failed: ${event.error} after ${event.attempts}`
  if (isDone) return `${event.id} done in ${event.durationMs}ms`
  if (event.kind === "ping") return "ping"
  return `${event.id} queued from ${event.payload.source}`
}

export function present(events: readonly (RelayEvent | undefined)[]): RelayEvent[] {
  return events.filter((event) => Boolean(event))
}

export function lastFailure(events: readonly RelayEvent[]): string | undefined {
  let found: string | undefined = undefined
  events.forEach((event) => {
    if (event.kind === "job.failed") found = event.error
  })
  return found?.toString()
}

const fail = (message: string): never => {
  throw new Error(message)
}

export function idOf(event: RelayEvent): string {
  if (event.kind === "ping") fail("ping has no id")
  return event.id
}

export function readPayload(raw: unknown): { id: string } | undefined {
  if (typeof raw === "object" && raw !== null) {
    return typeof raw.id === "string" ? { id: raw.id } : undefined
  }
  return undefined
}

export function failedAttempts(event: RelayEvent): number {
  let { kind } = event
  if (kind === "job.failed") return event.attempts
  return 0
}
