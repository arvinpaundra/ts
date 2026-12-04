
export interface JobStarted {
  readonly _tag: "JobStarted"
  readonly jobId: string
  readonly worker: string
}
export interface JobFailed {
  readonly _tag: "JobFailed"
  readonly jobId: string
  readonly reason: string
}
export interface JobSucceeded {
  readonly _tag: "JobSucceeded"
  readonly jobId: string
}
export type JobEvent = JobStarted | JobFailed | JobSucceeded

export function pipe<A>(a: A): A
export function pipe<A, B>(a: A, ab: (a: A) => B): B
export function pipe<A, B, C>(a: A, ab: (a: A) => B, bc: (b: B) => C): C
export function pipe<A, B, C, D>(a: A, ab: (a: A) => B, bc: (b: B) => C, cd: (c: C) => D): D
export function pipe<A, B, C, D, E>(
  a: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
): E
export function pipe<A, B, C, D, E, F>(
  a: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F,
): F
export function pipe<A, B, C, D, E, F, G>(
  a: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F,
  fg: (f: F) => G,
): G
export function pipe(value: unknown, ...fns: Array<(x: unknown) => unknown>): unknown {
  return fns.reduce((acc, fn) => fn(acc), value)
}

export function flow<A extends unknown[], B>(ab: (...a: A) => B): (...a: A) => B
export function flow<A extends unknown[], B, C>(ab: (...a: A) => B, bc: (b: B) => C): (...a: A) => C
export function flow<A extends unknown[], B, C, D>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
): (...a: A) => D
export function flow<A extends unknown[], B, C, D, E>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
): (...a: A) => E
export function flow<A extends unknown[], B, C, D, E, F>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F,
): (...a: A) => F
export function flow<A extends unknown[], B, C, D, E, F, G>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F,
  fg: (f: F) => G,
): (...a: A) => G
export function flow(
  first: (...args: never[]) => unknown,
  ...rest: Array<(x: unknown) => unknown>
): (...args: never[]) => unknown {
  return (...args) => rest.reduce((acc, fn) => fn(acc), first(...args))
}

export const map =
  <A, B>(f: (a: A) => B) =>
  (xs: readonly A[]): B[] =>
    xs.map((x) => f(x))

export function filter<A, B extends A>(pred: (a: A) => a is B): (xs: readonly A[]) => B[]
export function filter<A>(pred: (a: A) => boolean): (xs: readonly A[]) => A[]
export function filter<A>(pred: (a: A) => boolean): (xs: readonly A[]) => A[] {
  return (xs) => xs.filter((x) => pred(x))
}

export const take =
  <A>(n: number) =>
  (xs: readonly A[]): A[] =>
    xs.slice(0, n)

export function summarize(events: readonly JobEvent[]): string[] {
  return pipe(
    events,
    filter((e): e is JobFailed => e._tag === "JobFailed"),
    map((e) => `${e.jobId}: ${e.reason}`),
    take(3),
  )
}
