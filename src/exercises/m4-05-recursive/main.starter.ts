// Relay loads its config from relay.json and lets an environment override part of it.
// An override names only the fields it changes, at any depth. The merged config must be frozen:
// nothing downstream should mutate it. Both rules can be written once, as recursive types.
// The starter's types are too shallow and `mergeConfig` ignores the override.
//
// Rules:
// - Json is any value JSON.parse can return: string, number, boolean, null, arrays of Json and
//   objects whose values are Json. Functions and undefined are not Json.
// - DeepReadonly<T> makes every property readonly at every depth. Arrays become readonly arrays.
//   Functions are left alone. Primitives are left alone.
// - DeepPartial<T> makes every property optional at every depth. Arrays are replaced whole, not
//   merged, so they stay as they are.
// - Paths<T> is the union of dotted paths to the fields of an object type, including the
//   intermediate objects: "server", "server.port", "queue.retry.attempts". Arrays are leaves.
// - mergeConfig(base, override) returns a new DeepReadonly<Config>. Each field takes the override
//   when present and the base otherwise. A nested object is merged field by field. `sources`
//   is replaced whole. Neither input is changed.
// - getPath(config, path) walks the dotted path and returns the value, or undefined if any step
//   is missing.

// TODO: Json refers to itself. Arrays and objects hold more Json.
export type Json = unknown

export interface Config {
  server: { host: string; port: number }
  queue: { concurrency: number; retry: { attempts: number; baseDelayMs: number } }
  sources: string[]
}

export type DeepReadonly<T> = T

export type DeepPartial<T> = Partial<T>

export type Paths<T> = string

export function mergeConfig(base: Config, override: DeepPartial<Config>): DeepReadonly<Config> {
  return base
}

export function getPath(config: DeepReadonly<Config>, path: Paths<Config>): unknown {
  return undefined
}
