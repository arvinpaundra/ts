// Relay routes every event to a handler. Today the handler table is a loose record, so a handler
// can be missing, misspelled, or get an event it does not understand. Derive the table from the
// RelayEvent union with a mapped type, and add three small mapped types Relay's config code needs.
//
// Rules:
// - Handlers has one key per event _tag. The handler for a tag takes exactly that event.
//   A missing tag is a type error, and so is an unknown one.
// - dispatch(handlers, event) calls the handler for event._tag with the event and returns nothing.
// - Mutable<T> removes `readonly` from every property of T, keeping optionality.
// - Complete<T> makes every optional property of T required, keeping `readonly`.
// - DataOnly<T> keeps only the properties of T whose type is not a function. Methods are functions.
// - dataOnly(obj) returns a copy of obj without its function-valued properties. Its type is
//   DataOnly<T>.

export type RelayEvent =
  | { readonly _tag: "WebhookReceived"; readonly source: string; readonly body: string }
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string }

export type Handlers = Record<string, (event: RelayEvent) => void>
export type Mutable<T> = T
export type Complete<T> = T
export type DataOnly<T> = T

export function dispatch(handlers: Handlers, event: RelayEvent): void {
  handlers[event._tag]?.(event)
}

export function dataOnly<T extends object>(obj: T): DataOnly<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => typeof value !== "function")) as DataOnly<T>
}
