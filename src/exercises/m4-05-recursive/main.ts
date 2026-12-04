
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

export interface Config {
  server: { host: string; port: number }
  queue: { concurrency: number; retry: { attempts: number; baseDelayMs: number } }
  sources: string[]
}

export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer U)[]
    ? readonly DeepReadonly<U>[]
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T

export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T

export type Paths<T> = T extends readonly unknown[]
  ? never
  : T extends object
    ? {
        [K in keyof T & string]: T[K] extends object ? K | `${K}.${Paths<T[K]>}` : K
      }[keyof T & string]
    : never

export function mergeConfig(base: Config, override: DeepPartial<Config>): DeepReadonly<Config> {
  return {
    server: {
      host: override.server?.host ?? base.server.host,
      port: override.server?.port ?? base.server.port,
    },
    queue: {
      concurrency: override.queue?.concurrency ?? base.queue.concurrency,
      retry: {
        attempts: override.queue?.retry?.attempts ?? base.queue.retry.attempts,
        baseDelayMs: override.queue?.retry?.baseDelayMs ?? base.queue.retry.baseDelayMs,
      },
    },
    sources: [...(override.sources ?? base.sources)],
  }
}

export function getPath(config: DeepReadonly<Config>, path: Paths<Config>): unknown {
  let current: unknown = config
  for (const key of path.split(".")) {
    if (typeof current !== "object" || current === null || !(key in current)) return undefined
    current = Reflect.get(current, key)
  }
  return current
}
