// Relay's pipeline helpers are full of "what is inside this type?" questions: the value inside a
// Promise, the value of a Result, the argument a handler takes. Today these types are `unknown`, so
// every caller has to cast. Write each one as a conditional type that uses `infer` to pull the
// answer out.
//
// Rules:
// - Unwrap<P> removes ONE level of Promise: Unwrap<Promise<number>> is number, and a type that is
//   not a Promise stays as it is. Unwrap<Promise<Promise<number>>> is Promise<number>.
// - ElementOf<T> is the element type of an array or readonly array, and never for anything else.
// - ResultValue<R> is the success type of a Result, ResultError<R> is the failure type. Both are
//   never when R is not a Result.
// - HandlerInput<H> is the type of the first parameter of a function type H, and never for a
//   non-function.
// - valueOr(result, fallback) returns result.value when ok, otherwise the fallback. The fallback
//   must have the success type of that result, and so does the return value.
// - callHandler(handler, input) calls handler(input). The input must match the handler's first
//   parameter, and the return type is the handler's return type.

export type Result<A, E = Error> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }

export type Unwrap<P> = unknown
export type ElementOf<T> = unknown
export type ResultValue<R> = unknown
export type ResultError<R> = unknown
export type HandlerInput<H> = unknown

export function valueOr(result: Result<unknown, unknown>, fallback: unknown): unknown {
  return result.ok ? result.value : fallback
}

export function callHandler(handler: (input: any) => unknown, input: unknown): unknown {
  return handler(input)
}
