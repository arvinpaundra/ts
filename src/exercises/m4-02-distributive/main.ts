export type RelayEvent =
  | { readonly _tag: "WebhookReceived"; readonly source: string; readonly body: string }
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string }

type PickByTag<E, Tag> = E extends { readonly _tag: Tag } ? E : never
export type EventOf<Tag extends RelayEvent["_tag"]> = PickByTag<RelayEvent, Tag>

type TagIfHasField<E, K extends PropertyKey> = E extends { readonly _tag: infer T } ? (K extends keyof E ? T : never) : never
export type TagsWithField<K extends PropertyKey> = TagIfHasField<RelayEvent, K>

export type IsNever<T> = [T] extends [never] ? true : false

export type ToArray<T> = T extends unknown ? T[] : never
export type ToArrayAll<T> = [T] extends [unknown] ? T[] : never

export function select<Tag extends RelayEvent["_tag"]>(events: readonly RelayEvent[], ...tags: Tag[]): EventOf<Tag>[] {
  const isWanted = (event: RelayEvent): event is EventOf<Tag> => tags.some((tag) => tag === event._tag)
  return events.filter(isWanted)
}
