export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly ms: number }

const absurd = (x: never): never => {
  throw new Error(`unhandled: ${JSON.stringify(x)}`)
}

export const describe = (event: JobEvent): string => {
  switch (event._tag) {
    case "JobQueued":
      return `${event.jobId} queued`
    case "JobStarted":
      return `${event.jobId} on ${event.worker}`
    case "JobFailed":
      return `${event.jobId} failed: ${event.reason}`
    case "JobSucceeded":
      return `${event.jobId} done in ${event.ms}ms`
    default:
      return absurd(event)
  }
}
