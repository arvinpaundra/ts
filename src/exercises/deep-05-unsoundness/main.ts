export interface Job {
  readonly id: string
  readonly kind: string
}

export interface Draft {
  readonly draft: true
  readonly kind: string
}

export interface Webhook {
  readonly source: string
}

export function withDraft(list: readonly (Job | Draft)[], draft: Draft): (Job | Draft)[] {
  return [...list, draft]
}

export interface Handler<E> {
  handle: (event: E) => void
}

export function dispatch<E>(handler: Handler<E>, event: E): void {
  handler.handle(event)
}

export interface Task {
  readonly state: "queued" | "running" | "done"
  readonly attempts: number
}

export function start(task: Task): Task {
  return { state: "running", attempts: task.attempts + 1 }
}

export function readJson(raw: string): unknown {
  return JSON.parse(raw)
}

export function isJob(value: unknown): value is Job {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "kind" in value &&
    typeof value.kind === "string"
  )
}

export function parseJob(raw: string): Job {
  const value = readJson(raw)
  if (!isJob(value)) throw new Error("invalid job")
  return value
}

export const Priority = { Low: 0, High: 1 } as const
export type Priority = (typeof Priority)[keyof typeof Priority]

export function toPriority(n: number): Priority {
  if (n === Priority.Low || n === Priority.High) return n
  throw new Error("invalid priority")
}
