import { expect, test } from "bun:test"
import { changedKeys, get, pick, pluck } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type JobStatus = "queued" | "running" | "failed" | "succeeded"
interface Job {
  readonly id: string
  readonly status: JobStatus
  readonly queuedAt: number
}
interface Settings {
  readonly port: number
  readonly queueUrl: string
  readonly debug: boolean
}

const settings: Settings = { port: 8080, queueUrl: "localhost:6379", debug: false }
const jobs: readonly Job[] = [
  { id: "j1", status: "queued", queuedAt: 1 },
  { id: "j2", status: "failed", queuedAt: 2 },
]

const port = get(settings, "port")
export type GetType = Expect<Equal<typeof port, number>>
const statuses = pluck(jobs, "status")
export type PluckType = Expect<Equal<typeof statuses, JobStatus[]>>
const changed = changedKeys(settings, settings)
export type ChangedType = Expect<Equal<typeof changed, (keyof Settings)[]>>
const picked = pick(settings, ["port"])
export type PickType = Expect<Equal<typeof picked, Pick<Settings, "port">>>
// @ts-expect-error: "prot" is not a key of Settings
get(settings, "prot")
// @ts-expect-error: "name" is not a key of Job
pluck(jobs, "name")
// @ts-expect-error: "host" is not a key of Settings
pick(settings, ["host"])

test("get reads a property", () => expect(get(settings, "queueUrl")).toBe("localhost:6379"))
test("pluck reads a property from each item", () => expect(pluck(jobs, "id")).toEqual(["j1", "j2"]))
test("pluck on no items is empty", () => {
  const none: readonly Job[] = []
  expect(pluck(none, "id")).toEqual([])
})
test("changedKeys lists changed keys in order", () =>
  expect(changedKeys(settings, { port: 9090, queueUrl: "localhost:6379", debug: true })).toEqual(["port", "debug"]))
test("changedKeys is empty when nothing changed", () => expect(changedKeys(settings, { ...settings })).toEqual([]))
test("changedKeys uses Object.is", () => expect(changedKeys({ n: NaN }, { n: NaN })).toEqual([]))
test("pick keeps only the keys asked for", () =>
  expect(pick(settings, ["port", "debug"])).toEqual({ port: 8080, debug: false }))
