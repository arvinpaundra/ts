import { expect, test } from "bun:test"
import {
  getPath,
  mergeConfig,
  type Config,
  type DeepPartial,
  type DeepReadonly,
  type Json,
  type Paths,
} from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type Frozen = Expect<
  Equal<
    DeepReadonly<Config>,
    {
      readonly server: { readonly host: string; readonly port: number }
      readonly queue: {
        readonly concurrency: number
        readonly retry: { readonly attempts: number; readonly baseDelayMs: number }
      }
      readonly sources: readonly string[]
    }
  >
>
export type Partial3 = Expect<
  Equal<
    DeepPartial<Config>,
    {
      server?: { host?: string; port?: number }
      queue?: { concurrency?: number; retry?: { attempts?: number; baseDelayMs?: number } }
      sources?: string[]
    }
  >
>
export type AllPaths = Expect<
  Equal<
    Paths<Config>,
    | "server"
    | "server.host"
    | "server.port"
    | "queue"
    | "queue.concurrency"
    | "queue.retry"
    | "queue.retry.attempts"
    | "queue.retry.baseDelayMs"
    | "sources"
  >
>
export type KeepFn = Expect<Equal<DeepReadonly<{ run: () => void }>, { readonly run: () => void }>>

const jsonValue: Json = { name: "relay", tags: ["a", 1, null], nested: { ok: true } }

export function misuse(config: DeepReadonly<Config>) {
  // @ts-expect-error: readonly at depth
  config.queue.retry.attempts = 9
  // @ts-expect-error: sources is a readonly array
  config.sources.push("github")
  // @ts-expect-error: "port" is not a top-level path
  getPath(config, "port")
  // @ts-expect-error: a function is not Json
  const bad: Json = { run: () => {} }
  // @ts-expect-error: undefined is not Json
  const missing: Json = undefined
  // @ts-expect-error: port must be a number
  const override: DeepPartial<Config> = { server: { port: "80" } }
  return [bad, missing, override, jsonValue]
}

const base: Config = {
  server: { host: "0.0.0.0", port: 3000 },
  queue: { concurrency: 4, retry: { attempts: 3, baseDelayMs: 100 } },
  sources: ["github"],
}

test("mergeConfig keeps the base when the override is empty", () => {
  expect(mergeConfig(base, {})).toEqual(base)
})

test("mergeConfig merges nested fields and replaces arrays", () => {
  const merged = mergeConfig(base, { queue: { retry: { attempts: 5 } }, sources: ["stripe", "github"] })
  expect(merged.queue).toEqual({ concurrency: 4, retry: { attempts: 5, baseDelayMs: 100 } })
  expect(merged.server).toEqual({ host: "0.0.0.0", port: 3000 })
  expect(merged.sources).toEqual(["stripe", "github"])
})

test("mergeConfig does not change its inputs", () => {
  const override = { server: { port: 8080 } }
  const merged = mergeConfig(base, override)
  expect(merged.server.port).toBe(8080)
  expect(base.server.port).toBe(3000)
  expect(merged.sources === base.sources).toBe(false)
})

test("getPath walks a dotted path", () => {
  expect(getPath(base, "server.port")).toBe(3000)
  expect(getPath(base, "queue.retry")).toEqual({ attempts: 3, baseDelayMs: 100 })
  expect(getPath(base, "sources")).toEqual(["github"])
})
