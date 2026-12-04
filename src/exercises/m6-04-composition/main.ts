
export interface RawWebhook {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}

export function pipe<A>(a: A): A
export function pipe<A, B>(a: A, ab: (a: A) => B): B
export function pipe<A, B, C>(a: A, ab: (a: A) => B, bc: (b: B) => C): C
export function pipe(a: unknown, ...fns: Array<(x: unknown) => unknown>): unknown {
  return fns.reduce((acc, f) => f(acc), a)
}

export function flow<A extends unknown[], B>(ab: (...a: A) => B): (...a: A) => B
export function flow<A extends unknown[], B, C>(ab: (...a: A) => B, bc: (b: B) => C): (...a: A) => C
export function flow<A extends unknown[], B, C, D>(ab: (...a: A) => B, bc: (b: B) => C, cd: (c: C) => D): (...a: A) => D
export function flow<A extends unknown[], B, C, D, E>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
): (...a: A) => E
export function flow(
  first: (...args: never[]) => unknown,
  ...rest: Array<(x: unknown) => unknown>
): (...args: never[]) => unknown {
  return (...args) => rest.reduce((acc, f) => f(acc), first(...args))
}

export const trimSource = (w: RawWebhook): RawWebhook => ({ ...w, source: w.source.trim() })

export const lowercaseSource = (w: RawWebhook): RawWebhook => ({ ...w, source: w.source.toLowerCase() })

const hopByHop = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade"])

export const dropHopByHop = (w: RawWebhook): RawWebhook => ({
  ...w,
  headers: Object.fromEntries(Object.entries(w.headers).filter(([name]) => !hopByHop.has(name.toLowerCase()))),
})

export const capBody =
  (max: number) =>
  (w: RawWebhook): RawWebhook =>
    w.body.length <= max ? w : { ...w, body: w.body.slice(0, max) }

export const normalize = (maxBody: number) => flow(trimSource, lowercaseSource, dropHopByHop, capBody(maxBody))
