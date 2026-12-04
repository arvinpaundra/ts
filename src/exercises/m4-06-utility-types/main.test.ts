import { expect, test } from "bun:test"
import { override, pickKeys } from "./main.ts"
import type {
  MyAwaited,
  MyExclude,
  MyExtract,
  MyNonNullable,
  MyOmit,
  MyParameters,
  MyPartial,
  MyPick,
  MyReadonly,
  MyRecord,
  MyRequired,
  MyReturnType,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type RelayEvent =
  | { readonly _tag: "WebhookReceived"; readonly source: string; readonly body: string }
  | { readonly _tag: "JobQueued"; readonly jobId: string; readonly attempt: number }
  | { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
  | { readonly _tag: "JobSucceeded"; readonly jobId: string }
interface Config {
  server: { host: string; port: number }
  queue: { concurrency: number; retry: { attempts: number; baseDelayMs: number } }
  sources: string[]
}
interface Options {
  readonly name: string
  timeoutMs?: number
  label?: string | undefined
}
type Tag = RelayEvent["_tag"]
declare function enqueue(kind: string, delayMs: number, urgent?: boolean): Promise<Promise<{ jobId: string }>>

export type PartialConfig = Expect<Equal<MyPartial<Config>, Partial<Config>>>
export type PartialOptions = Expect<Equal<MyPartial<Options>, Partial<Options>>>
export type RequiredOptions = Expect<Equal<MyRequired<Options>, Required<Options>>>
export type ReadonlyConfig = Expect<Equal<MyReadonly<Config>, Readonly<Config>>>
export type PickConfig = Expect<Equal<MyPick<Config, "server" | "sources">, Pick<Config, "server" | "sources">>>
export type PickOptions = Expect<Equal<MyPick<Options, "timeoutMs">, Pick<Options, "timeoutMs">>>
export type RecordTags = Expect<Equal<MyRecord<Tag, number>, Record<Tag, number>>>
export type RecordLiteral = Expect<Equal<MyRecord<"a" | "b", string[]>, { a: string[]; b: string[] }>>
export type ExcludeTags = Expect<Equal<MyExclude<Tag, `Job${string}`>, "WebhookReceived">>
export type ExcludeEvents = Expect<Equal<MyExclude<RelayEvent, { jobId: string }>, Exclude<RelayEvent, { jobId: string }>>>
export type ExtractTags = Expect<Equal<MyExtract<Tag, `Job${string}`>, "JobQueued" | "JobFailed" | "JobSucceeded">>
export type ExtractEvents = Expect<Equal<MyExtract<RelayEvent, { reason: string }>, Extract<RelayEvent, { reason: string }>>>
export type OmitConfig = Expect<Equal<MyOmit<Config, "sources">, Omit<Config, "sources">>>
export type OmitOptions = Expect<Equal<MyOmit<Options, "name" | "label">, Omit<Options, "name" | "label">>>
export type OmitUnknownKey = Expect<Equal<MyOmit<Options, "nope">, Omit<Options, "nope">>>
export type NonNullType = Expect<Equal<MyNonNullable<string | null | undefined>, string>>
export type NonNullNever = Expect<Equal<MyNonNullable<null>, never>>
export type ReturnOfEnqueue = Expect<Equal<MyReturnType<typeof enqueue>, ReturnType<typeof enqueue>>>
export type ReturnOfArrow = Expect<Equal<MyReturnType<() => number>, number>>
export type ParametersOfEnqueue = Expect<Equal<MyParameters<typeof enqueue>, Parameters<typeof enqueue>>>
export type ParametersEmpty = Expect<Equal<MyParameters<() => void>, []>>
export type AwaitedNested = Expect<Equal<MyAwaited<Promise<Promise<number>>>, number>>
export type AwaitedEnqueue = Expect<Equal<MyAwaited<ReturnType<typeof enqueue>>, { jobId: string }>>
export type AwaitedPlain = Expect<Equal<MyAwaited<string>, string>>
export type AwaitedUnion = Expect<Equal<MyAwaited<Promise<string> | number | null>, Awaited<Promise<string> | number | null>>>
export type AwaitedNull = Expect<Equal<MyAwaited<undefined>, undefined>>

const base: Config = {
  server: { host: "localhost", port: 8080 },
  queue: { concurrency: 4, retry: { attempts: 3, baseDelayMs: 100 } },
  sources: ["github"],
}
const patched = override(base, { sources: ["github", "stripe"] })
export type OverrideType = Expect<Equal<typeof patched, Readonly<Config>>>
const picked = pickKeys(base, ["server"])
export type PickKeysType = Expect<Equal<typeof picked, Pick<Config, "server">>>

export function typeChecks() {
  // @ts-expect-error: "nope" is not a key of Config
  override(base, { nope: 1 })
  // @ts-expect-error: sources must be string[]
  override(base, { sources: [1] })
  // @ts-expect-error: the result is readonly
  patched.sources = []
  // @ts-expect-error: "nope" is not a key of Config
  pickKeys(base, ["nope"])
  // @ts-expect-error: MyPick needs real keys of T
  type Bad = MyPick<Config, "nope">
}

test("override replaces only the keys in the patch", () => {
  const next = override(base, { sources: ["stripe"] })
  expect(next.sources).toEqual(["stripe"])
  expect(next.server).toEqual({ host: "localhost", port: 8080 })
})
test("override does not change the base", () => {
  override(base, { server: { host: "0.0.0.0", port: 1 } })
  expect(base.server.port).toBe(8080)
})
test("pickKeys keeps only the keys asked for", () =>
  expect(pickKeys(base, ["sources"])).toEqual({ sources: ["github"] }))
test("pickKeys with no keys is empty", () => expect(pickKeys(base, [])).toEqual({}))
