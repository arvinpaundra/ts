export type Result<A, E = Error> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }

export type Unwrap<P> = P extends Promise<infer V> ? V : P
export type ElementOf<T> = T extends readonly (infer U)[] ? U : never
export type ResultValue<R> = R extends { readonly ok: true; readonly value: infer V } ? V : never
export type ResultError<R> = R extends { readonly ok: false; readonly error: infer E } ? E : never
export type HandlerInput<H> = H extends (input: infer I, ...rest: never[]) => unknown ? I : never

export function valueOr<R extends Result<unknown, unknown>>(result: R, fallback: ResultValue<R>): ResultValue<R>
export function valueOr(result: Result<unknown, unknown>, fallback: unknown): unknown {
  return result.ok ? result.value : fallback
}

export function callHandler<H extends (input: never) => unknown>(handler: H, input: HandlerInput<H>): ReturnType<H>
export function callHandler(handler: (input: unknown) => unknown, input: unknown): unknown {
  return handler(input)
}
