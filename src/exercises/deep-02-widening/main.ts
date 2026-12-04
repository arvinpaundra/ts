export const STATUSES = ["queued", "running", "done", "failed"] as const
export type Status = (typeof STATUSES)[number]

export interface Job {
  id: string
  status: Status
  attempts: number
}

type Route = { method: "GET" | "POST"; path: string }

export function defineRoutes<const T extends Record<string, Route>>(routes: T): T {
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
} satisfies Record<Status, (job: Job) => string>

export function describeJob(job: Job): string {
  return handlers[job.status](job)
}

export const initial = { id: "j0", status: "queued", attempts: 0 } satisfies Job

export function enqueue(job: Job): Job {
  return { ...job, status: "queued" }
}

export function nextStatus(status: Status): Status | undefined {
  switch (status) {
    case "queued":
      return "running"
    case "running":
      return "done"
    default:
      return undefined
  }
}
