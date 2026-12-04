export interface JobDefinition<P, R> {
  run(raw: unknown): R
  parse(raw: unknown): P
}

export function createJob<P, R>(parse: (raw: unknown) => P, handle: (payload: P) => R): JobDefinition<P, R> {
  return {
    parse,
    run: (raw) => handle(parse(raw)),
  }
}

export interface Draft {
  name: string
}

export interface QueuedJob extends Draft {
  id: string
}

export function withFallback<T>(primary: T | undefined, fallback: NoInfer<T>): T {
  return primary ?? fallback
}

export function normalize<T>(input: T | T[]): T[] {
  return Array.isArray(input) ? input : [input]
}

export function toMillis(input: string): number
export function toMillis(input: number): number
export function toMillis(input: string | number): number
export function toMillis(input: string | number): number {
  if (typeof input === "number") return input
  return input.endsWith("s") ? Number(input.slice(0, -1)) * 1000 : Number(input)
}
