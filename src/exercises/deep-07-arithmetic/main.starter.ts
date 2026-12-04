// Relay retries a job up to maxAttempts times. The policy is a literal, so the types can know it:
// a three-attempt policy has exactly three steps, and each step's attempt is 1, 2 or 3. Numbers in
// types are tuple lengths, so every type here builds tuples.
//
// The starter's Tuple is the naive version: it builds the tuple as it unwinds, so the compiler
// gives up on lengths past a few dozen ("Type instantiation is excessively deep"). Keep the
// state in an accumulator parameter so the recursive call is the whole result of its branch. Then
// a length of 500 works. Do not rely on an exact limit: just make 500 work.
//
// Rules:
// - Tuple<T, N> is a tuple of N copies of T. Tuple<T, number> is T[].
// - Add<A, B> and Subtract<A, B> work on literal numbers up to a few hundred. Subtract<3, 5> is never.
// - LessThan<A, B> is true when A < B and false otherwise, including when A equals B.
// - Range<From, To> is the union of the integers from From to To, both included.
//   Range<5, 2> is never. Use an accumulator, so Range<1, 500> works.
// - repeat(value, count) returns count copies of value, typed Tuple<T, N>.
// - range(from, to) returns the integers from..to inclusive, or [] when from > to.
// - schedule(maxAttempts, baseDelayMs) returns one step per attempt: attempt numbers start at 1,
//   and delayMs doubles each attempt, starting at baseDelayMs. Its type has exactly maxAttempts
//   steps, each { attempt: Range<1, N>; delayMs: number }.

export type Tuple<T, N extends number, Acc extends T[] = []> = Acc["length"] extends N
  ? []
  : [T, ...Tuple<T, N, [...Acc, T]>]

export type Add<A extends number, B extends number> = number

export type Subtract<A extends number, B extends number> = number

export type LessThan<A extends number, B extends number> = boolean

export type Range<From extends number, To extends number> = number

export function repeat<T, N extends number>(value: T, count: N): Tuple<T, N> {
  return [] as never
}

export function range<From extends number, To extends number>(from: From, to: To): Range<From, To>[] {
  return []
}

export type Step<N extends number> = {
  readonly attempt: Range<1, N>
  readonly delayMs: number
}

export function schedule<N extends number>(maxAttempts: N, baseDelayMs: number): Tuple<Step<N>, N> {
  return [] as never
}
