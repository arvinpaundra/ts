// Relay receives webhooks from different systems. Each one describes a job in its own words.
// Turn the `unknown` body into a JobEvent once, here, and nothing after this re-checks it.
// The starter takes `any` and casts, so a bad body flows straight through. Take `unknown`,
// parse the "cron" source too, and make every rule hold.
//
// Rules:
// - Take the body as `unknown`, never `any`. Throw an Error for anything wrong.
// - parseWebhook("ci", body): body is { type, build: { id, runner? }, conclusion?, message?, timestamp }
//   - type "build.queued" is JobQueued, "build.started" is JobStarted (worker = build.runner, required),
//     "build.finished" is JobSucceeded when conclusion is "success" and JobFailed when it is "failure"
//     (reason = message, or "failed" when there is none). jobId = build.id, at = timestamp.
// - parseWebhook("cron", body): body is { job, state, host?, error?, at }
//   - state "queued" is JobQueued, "running" is JobStarted (worker = host, required), "ok" is JobSucceeded,
//     "error" is JobFailed (reason = error, or "failed" when there is none).
// - Errors: unknown source: <source>, <source>: expected an object, <source>: <path> must be a <type>
//   (for example ci: build.id must be a string), ci: unknown type <value>, cron: unknown state <value>

export type JobEvent =
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly at: number }
  | { readonly _tag: "JobStarted"; readonly jobId: string; readonly worker: string; readonly at: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string; readonly at: number }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string; readonly at: number }

export function parseWebhook(source: string, body: any): JobEvent {
  if (source === "ci") {
    const at = body.timestamp as number
    const jobId = body.build.id as string
    if (body.type === "build.queued") return { _tag: "JobQueued", jobId, at }
    if (body.type === "build.started") return { _tag: "JobStarted", jobId, worker: body.build.runner as string, at }
    return { _tag: "JobSucceeded", jobId, at }
  }
  return body as JobEvent
}
