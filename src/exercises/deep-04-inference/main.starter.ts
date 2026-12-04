// Relay's job API infers the wrong types in four places. Fix the SIGNATURES (and the bodies that
// go with them) so the tests pass. The tests do not change.
//
// Rules:
// - createJob is called as createJob(parse, handle), parser first:
//     createJob((raw) => ({ to: String(raw) }), (payload) => payload.to.length)
//   `payload` must be inferred from what parse returns. Today the parameters are declared in
//   the other order, so the context flows the wrong way. run(raw) parses, then handles.
// - withFallback(primary, fallback) returns primary ?? fallback. T comes from `primary` only.
//   A fallback that is a supertype of T (a Draft where a QueuedJob is expected) must be an error,
//   not silently widen T to Draft.
// - normalize wraps a single value in an array and returns an array unchanged:
//   normalize("a") and normalize(["a", "b"]) are both string[]. Today the array case infers
//   T as string[].
// - toMillis accepts "5s", "250" and numbers, and must also accept a value of type
//   string | number. Overload signatures hide the implementation signature, so add one that
//   accepts the union. "5s" is 5000, "250" is 250 and a number is returned unchanged.

export interface JobDefinition<P, R> {
  run(raw: unknown): R
  parse(raw: unknown): P
}

export function createJob<P, R>(handle: (payload: P) => R, parse: (raw: unknown) => P): JobDefinition<P, R> {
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

export function withFallback<T>(primary: T | undefined, fallback: T): T {
  return primary ?? fallback
}

export function normalize<T>(input: T): T[] {
  return [input]
}

export function toMillis(input: string): number
export function toMillis(input: number): number
export function toMillis(input: string | number): number {
  return Number(input)
}
