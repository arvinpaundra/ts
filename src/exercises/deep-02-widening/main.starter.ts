// Relay's route table, status list and handler table lose their literal types: every "GET"
// becomes string and every handler parameter is implicitly any. Fix the DECLARATIONS (not the
// tests) so the literal types survive and the handlers are contextually typed.
//
// Rules:
// - STATUSES keeps its four literals, so Status is exactly "queued" | "running" | "done" | "failed".
// - defineRoutes keeps `method` and `path` as literal types: RoutePath must be exactly
//   "/health" | "/hooks/:source".
// - handlers has one function per Status and nothing else, and each parameter is a Job without
//   writing an annotation on it. The inferred type of handlers.queued is (job: Job) => string.
// - initial must satisfy Job but keep status as the literal "queued", so enqueue(initial) works.
// - nextStatus: "queued" -> "running", "running" -> "done", anything else -> undefined.

export const STATUSES = ["queued", "running", "done", "failed"]
export type Status = (typeof STATUSES)[number]

export interface Job {
  id: string
  status: Status
  attempts: number
}

type Route = { method: "GET" | "POST"; path: string }

export function defineRoutes<T extends Record<string, Route>>(routes: T): T {
  return routes
}

export const routes = defineRoutes({
  health: { method: "GET", path: "/health" },
  hook: { method: "POST", path: "/hooks/:source" },
})

export type RoutePath = (typeof routes)[keyof typeof routes]["path"]

export function routeLines(): string[] {
  return Object.values(routes).map((route) => `${route.method} ${route.path}`)
}

export const handlers = {
  queued: (job) => `queue ${job.id}`,
  running: (job) => `run ${job.id} attempt ${job.attempts}`,
  done: (job) => `finish ${job.id}`,
  failed: (job) => `fail ${job.id} after ${job.attempts}`,
}

export function describeJob(job: Job): string {
  return handlers[job.status](job)
}

export const initial = { id: "j0", status: "queued", attempts: 0 }

export function enqueue(job: Job): Job {
  return { ...job, status: "queued" }
}

export function nextStatus(status: Status): Status | undefined {
  return undefined
}
