
export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly at: number }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string; readonly at: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string; readonly at: number }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly at: number }

type Obj = Record<string, unknown>

const isRecord = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function readObject(value: unknown, source: string, path?: string): Obj {
  if (!isRecord(value)) throw new Error(path === undefined ? `${source}: expected an object` : `${source}: ${path} must be an object`)
  return value
}

function readString(obj: Obj, key: string, source: string, path: string = key): string {
  const value = obj[key]
  if (typeof value !== "string") throw new Error(`${source}: ${path} must be a string`)
  return value
}

function readNumber(obj: Obj, key: string, source: string, path: string = key): number {
  const value = obj[key]
  if (typeof value !== "number") throw new Error(`${source}: ${path} must be a number`)
  return value
}

function readOptionalString(obj: Obj, key: string, source: string, path: string = key): string | undefined {
  return obj[key] === undefined ? undefined : readString(obj, key, source, path)
}

function parseCi(body: unknown): JobEvent {
  const root = readObject(body, "ci")
  const build = readObject(root["build"], "ci", "build")
  const jobId = readString(build, "id", "ci", "build.id")
  const runner = readOptionalString(build, "runner", "ci", "build.runner")
  const at = readNumber(root, "timestamp", "ci")
  const type = readString(root, "type", "ci")
  switch (type) {
    case "build.queued":
      return { _tag: "JobQueued", jobId, at }
    case "build.started":
      if (runner === undefined) throw new Error("ci: build.runner must be a string")
      return { _tag: "JobStarted", jobId, worker: runner, at }
    case "build.finished": {
      const conclusion = readString(root, "conclusion", "ci")
      if (conclusion === "success") return { _tag: "JobSucceeded", jobId, at }
      if (conclusion === "failure") {
        return { _tag: "JobFailed", jobId, reason: readOptionalString(root, "message", "ci") ?? "failed", at }
      }
      throw new Error(`ci: unknown conclusion ${conclusion}`)
    }
    default:
      throw new Error(`ci: unknown type ${type}`)
  }
}

function parseCron(body: unknown): JobEvent {
  const root = readObject(body, "cron")
  const jobId = readString(root, "job", "cron")
  const at = readNumber(root, "at", "cron")
  const state = readString(root, "state", "cron")
  switch (state) {
    case "queued":
      return { _tag: "JobQueued", jobId, at }
    case "running":
      return { _tag: "JobStarted", jobId, worker: readString(root, "host", "cron"), at }
    case "ok":
      return { _tag: "JobSucceeded", jobId, at }
    case "error":
      return { _tag: "JobFailed", jobId, reason: readOptionalString(root, "error", "cron") ?? "failed", at }
    default:
      throw new Error(`cron: unknown state ${state}`)
  }
}

const parsers = { ci: parseCi, cron: parseCron } satisfies Record<string, (body: unknown) => JobEvent>

const SOURCES = ["ci", "cron"] as const

export function parseWebhook(source: string, body: unknown): JobEvent {
  const known = SOURCES.find((s) => s === source)
  if (known === undefined) throw new Error(`unknown source: ${source}`)
  return parsers[known](body)
}
