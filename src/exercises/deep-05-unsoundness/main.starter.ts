// Relay passes jobs, tasks and raw JSON around. Five places type-check today and break at runtime.
// Close each hole with a better type or a runtime guard, so the unsafe use is rejected by the
// compiler or handled at runtime. Do not use `any`, `as` casts or `!`.
//
// Rules:
// - withDraft(list, draft) returns a NEW array with the draft appended. It must not mutate the
//   caller's array, and its parameter must not allow pushing (a Job[] is not a safe
//   (Job | Draft)[]).
// - Handler<E> declares `handle` so that a Handler<Job> is NOT assignable to
//   Handler<Job | Webhook> (method syntax is bivariant, property syntax is not).
// - Task is immutable. start(task) returns a NEW task with state "running" and attempts + 1.
//   Assigning to task.state must be a compile error.
// - readJson(raw) returns `unknown`. isJob checks id and kind are strings. parseJob(raw) returns a
//   Job or throws an Error whose message contains "invalid job".
// - Priority is exactly 0 | 1 as a type: a plain `number` must not be assignable to it.
//   Priority.Low is 0 and Priority.High is 1. toPriority(n) returns the matching Priority or
//   throws an Error whose message contains "invalid priority".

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

export function withDraft(list: (Job | Draft)[], draft: Draft): void {
  list.push(draft)
}

export interface Handler<E> {
  handle(event: E): void
}

export function dispatch<E>(handler: Handler<E>, event: E): void {
  handler.handle(event)
}

export interface Task {
  state: "queued" | "running" | "done"
  attempts: number
}

export function start(task: Task): void {
  task.state = "running"
  task.attempts += 1
}

export function readJson(raw: string) {
  return JSON.parse(raw)
}

export function isJob(value: unknown): value is Job {
  return true
}

export function parseJob(raw: string): Job {
  return readJson(raw)
}

export enum Priority {
  Low,
  High,
}

export function toPriority(n: number): Priority {
  return n
}
