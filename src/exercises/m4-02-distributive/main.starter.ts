// Relay has one union of events and many places that want "just the JobFailed ones" or "every event
// that carries a jobId". Conditional types over a union do this work, but only if you know that they
// distribute: the condition runs once per member. The types below are placeholders. Write them,
// then fix the type that does not distribute the way you want.
//
// Rules:
// - EventOf<Tag> is the member(s) of RelayEvent whose _tag is Tag. Tag may be a union of tags.
// - TagsWithField<K> is the union of _tag values of the members that have a property named K.
//   TagsWithField<"jobId"> is "JobQueued" | "JobFailed" | "JobSucceeded".
// - IsNever<T> is true when T is never and false otherwise. IsNever<never> must be true.
// - ToArray<T> turns each member of a union into its own array: ToArray<string | number> is
//   string[] | number[].
// - ToArrayAll<T> keeps the union together: ToArrayAll<string | number> is (string | number)[].
// - select(events, ...tags) returns the events whose _tag is one of the tags, in order. The result
//   type is EventOf<Tag>[].

export type RelayEvent =
  | { readonly _tag: "WebhookReceived"; readonly source: string; readonly body: string }
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string }

export type EventOf<Tag extends RelayEvent["_tag"]> = RelayEvent
export type TagsWithField<K extends PropertyKey> = RelayEvent["_tag"]
export type IsNever<T> = T extends never ? true : false
export type ToArray<T> = T[]
export type ToArrayAll<T> = T[]

export function select<Tag extends RelayEvent["_tag"]>(
  events: readonly RelayEvent[],
  ...tags: Tag[]
): RelayEvent[] {
  return events.filter((event) => tags.some((tag) => tag === event._tag))
}
