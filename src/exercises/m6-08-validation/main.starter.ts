// Relay lets an operator register a webhook source from a form. flatMap would report only the first
// bad field, and the operator would fix them one at a time. Validation runs every field validator
// and reports all the errors at once. The Result type and the four field validators are given.
// Write struct, all and validateSource. The struct overload is given: callers see it, the second
// signature is the loose implementation.
//
// Rules:
// - struct(shape) takes an object of Validations. If all succeed it returns ok with an object of
//   the same keys and the successful values. Otherwise it returns err with EVERY error from EVERY
//   field, in the order of the keys of shape (and in the order each field reported them).
// - all(vs) does the same for a list: ok with all values in order, or err with every error.
// - validateSource(input) validates all four fields with struct. Only when every field is valid,
//   it also checks that the secret does not contain the name. The error is
//   { field: "secret", message: "secret must not contain the name" }. A cross-field rule needs the
//   values, so it must not run while a field is invalid.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export type NonEmptyArray<A> = readonly [A, ...A[]]
export interface FieldError {
  readonly field: string
  readonly message: string
}
export type Validation<A> = Result<A, NonEmptyArray<FieldError>>

export interface SourceInput {
  readonly name: string
  readonly url: string
  readonly retries: number
  readonly secret: string
}
export interface Source {
  readonly name: string
  readonly url: string
  readonly retries: number
  readonly secret: string
}

export const fail = (field: string, message: string): Validation<never> => err([{ field, message }])

export const flatMap =
  <A, B>(f: (a: A) => Validation<B>) =>
  (v: Validation<A>): Validation<B> =>
    v.ok ? f(v.value) : v

export const validateName = (name: string): Validation<string> => {
  const trimmed = name.trim()
  return trimmed.length >= 1 && trimmed.length <= 32 ? ok(trimmed) : fail("name", "name must be 1-32 characters")
}
export const validateUrl = (url: string): Validation<string> =>
  url.startsWith("https://") ? ok(url) : fail("url", "url must start with https://")
export const validateRetries = (n: number): Validation<number> =>
  Number.isInteger(n) && n >= 0 && n <= 10 ? ok(n) : fail("retries", "retries must be an integer from 0 to 10")
export const validateSecret = (secret: string): Validation<string> =>
  secret.length >= 8 ? ok(secret) : fail("secret", "secret must be at least 8 characters")

export function struct<S extends Readonly<Record<string, Validation<unknown>>>>(
  shape: S,
): Validation<{ readonly [K in keyof S]: S[K] extends Validation<infer A> ? A : never }>
export function struct(shape: Readonly<Record<string, Validation<unknown>>>): Validation<Record<string, unknown>> {
  return ok({})
}

export const all = <A>(vs: readonly Validation<A>[]): Validation<A[]> => ok([])

export const validateSource = (input: SourceInput): Validation<Source> => ok(input)
