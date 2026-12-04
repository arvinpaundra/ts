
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
  const values: Record<string, unknown> = {}
  const errors: FieldError[] = []
  for (const [key, v] of Object.entries(shape)) {
    if (v.ok) values[key] = v.value
    else errors.push(...v.error)
  }
  const [first, ...rest] = errors
  return first === undefined ? ok(values) : err([first, ...rest])
}

export const all = <A>(vs: readonly Validation<A>[]): Validation<A[]> => {
  const values: A[] = []
  const errors: FieldError[] = []
  for (const v of vs) {
    if (v.ok) values.push(v.value)
    else errors.push(...v.error)
  }
  const [first, ...rest] = errors
  return first === undefined ? ok(values) : err([first, ...rest])
}

export const validateSource = (input: SourceInput): Validation<Source> =>
  flatMap((s: Source): Validation<Source> =>
    s.secret.includes(s.name) ? fail("secret", "secret must not contain the name") : ok(s),
  )(
    struct({
      name: validateName(input.name),
      url: validateUrl(input.url),
      retries: validateRetries(input.retries),
      secret: validateSecret(input.secret),
    }),
  )
