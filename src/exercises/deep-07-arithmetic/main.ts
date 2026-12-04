export type Tuple<T, N extends number, Acc extends T[] = []> = number extends N
  ? T[]
  : Acc["length"] extends N
    ? Acc
    : Tuple<T, N, [...Acc, T]>

export type Add<A extends number, B extends number> = [...Tuple<unknown, A>, ...Tuple<unknown, B>]["length"]

export type Subtract<A extends number, B extends number> = Tuple<unknown, A> extends [
  ...Tuple<unknown, B>,
  ...infer Rest,
]
  ? Rest["length"]
  : never

export type LessThan<A extends number, B extends number> = Tuple<unknown, A> extends [
  ...Tuple<unknown, B>,
  ...unknown[],
]
  ? false
  : true

type RangeLoop<
  From extends number,
  To extends number,
  Cur extends unknown[] = Tuple<unknown, From>,
  Out extends number = never,
> = Cur["length"] extends To ? Out | To : RangeLoop<From, To, [...Cur, unknown], Out | Cur["length"]>

export type Range<From extends number, To extends number> = LessThan<To, From> extends true
  ? never
  : RangeLoop<From, To>

export function repeat<T, N extends number>(value: T, count: N): Tuple<T, N>
export function repeat(value: unknown, count: number): unknown {
  return Array.from({ length: count }, () => value)
}

export function range<From extends number, To extends number>(from: From, to: To): Range<From, To>[]
export function range(from: number, to: number): number[] {
  const out: number[] = []
  for (let i = from; i <= to; i++) out.push(i)
  return out
}

export type Step<N extends number> = {
  readonly attempt: Range<1, N>
  readonly delayMs: number
}

export function schedule<N extends number>(maxAttempts: N, baseDelayMs: number): Tuple<Step<N>, N>
export function schedule(maxAttempts: number, baseDelayMs: number): unknown {
  return Array.from({ length: maxAttempts }, (_, i) => ({ attempt: i + 1, delayMs: baseDelayMs * 2 ** i }))
}
