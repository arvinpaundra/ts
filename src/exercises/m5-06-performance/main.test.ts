import { expect, test } from "bun:test"
import {
  depNames,
  NotifyFailed,
  pathsOf,
  type ClockPort,
  type Deps,
  type LoggerPort,
  type NotifyPort,
  type Paths,
  type QueuePort,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
type Flat<T> = { [K in keyof T]: T[K] }

export type DepsSame = Expect<Equal<Flat<Deps>, Flat<QueuePort & ClockPort & LoggerPort & NotifyPort>>>
export type DepsKeys = Expect<Equal<keyof Deps, "queue" | "clock" | "logger" | "notify">>

interface Settings {
  readonly port: number
  readonly db: { readonly host: string; readonly pool: { readonly max: number } }
}
interface Node {
  readonly name: string
  readonly next: Node
}
export type SettingsPaths = Expect<Equal<Paths<Settings>, "port" | "db" | "db.host" | "db.pool" | "db.pool.max">>
export type NodePaths = Expect<
  Equal<Paths<Node>, "name" | "next" | "next.name" | "next.next" | "next.next.name" | "next.next.next">
>
export function typeChecks() {
  // @ts-expect-error: a fourth segment is past the limit
  const tooDeep: Paths<Node> = "next.next.next.name"
  return tooDeep
}

const fakeDeps: Deps = {
  queue: { take: async () => null, ack: async () => {} },
  notify: { send: async () => ({ ok: true, value: undefined }) },
  logger: { info: () => {}, error: () => {} },
  clock: { now: () => 0 },
}

test("depNames lists the keys alphabetically", () => {
  expect(depNames(fakeDeps)).toEqual(["clock", "logger", "notify", "queue"])
})
test("pathsOf lists dotted paths depth first", () => {
  const settings = { port: 1, db: { host: "h", pool: { max: 2 } } }
  expect(pathsOf(settings)).toEqual(["port", "db", "db.host", "db.pool", "db.pool.max"])
  expect(pathsOf(settings, 2)).toEqual(["port", "db", "db.host", "db.pool"])
})
test("pathsOf stops on a cyclic object", () => {
  const node: { name: string; next?: unknown } = { name: "n" }
  node.next = node
  expect(pathsOf(node)).toEqual(["name", "next", "next.name", "next.next", "next.next.name", "next.next.next"])
})
test("NotifyFailed keeps its status", () => expect(new NotifyFailed(503).status).toBe(503))
