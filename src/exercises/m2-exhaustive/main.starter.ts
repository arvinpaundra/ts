// Relay drops events it doesn't handle. Make the compiler refuse that.
// 1. Handle the two missing events so `absurd(event)` type-checks.
// 2. Press Run: the tests check what each event describes to.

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
    default:
      return absurd(event)
  }
}

console.log(describe({ _tag: "JobQueued", jobId: "job_1" }))
