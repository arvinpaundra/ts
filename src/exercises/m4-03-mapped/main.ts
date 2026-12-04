export type RelayEvent =
  | { readonly _tag: "WebhookReceived"; readonly source: string; readonly body: string }
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string }

export type Handlers = { [E in RelayEvent as E["_tag"]]: (event: E) => void }
export type Mutable<T> = { -readonly [K in keyof T]: T[K] }
export type Complete<T> = { [K in keyof T]-?: T[K] }
export type DataOnly<T> = { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K] }

export function dispatch(handlers: Handlers, event: RelayEvent): void {
  switch (event._tag) {
    case "WebhookReceived":
      return handlers.WebhookReceived(event)
    case "JobQueued":
      return handlers.JobQueued(event)
    case "JobFailed":
      return handlers.JobFailed(event)
    case "JobSucceeded":
      return handlers.JobSucceeded(event)
  }
}

export function dataOnly<T extends object>(obj: T): DataOnly<T>
export function dataOnly(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value !== "function") out[key] = value
  }
  return out
}
