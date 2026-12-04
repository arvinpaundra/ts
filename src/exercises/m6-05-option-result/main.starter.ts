// Relay verifies a webhook's signature with the secret registered for its source. Looking up the
// secret can find nothing (Option), and verifying can fail (Result). Implement the data-last
// combinators in O and R, then use them to write findSecret and verify as one pipe each.
//
// Rules:
// - O.fromNullable(a) is None for null and undefined, Some(a) otherwise. O.map and O.flatMap leave
//   None alone. O.getOrElse(onNone) returns the value or onNone(). O.match(onNone, onSome) folds.
// - R.map changes the success, R.mapError changes the failure, R.flatMap runs the next step only
//   after a success and keeps the first error. R.getOrElse(onErr) and R.match(onErr, onOk) leave
//   the Result world. R.fromOption(onNone) turns None into err(onNone()).
// - findSecret looks the source up in the secrets record. A missing source is None.
// - verify(secrets)(webhook) is ok(webhook) when the signature header "x-signature" equals
//   sign(secret, body). Otherwise it is one of:
//     { _tag: "UnknownSource", source }   no secret for that source
//     { _tag: "MissingSignature" }        the header is absent
//     { _tag: "BadSignature" }            the header is present but wrong
//   The source is checked before the header.

export type Option<A> = { readonly _tag: "Some"; readonly value: A } | { readonly _tag: "None" }
export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }

export const some = <A>(value: A): Option<A> => ({ _tag: "Some", value })
export const none: Option<never> = { _tag: "None" }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export function pipe<A>(a: A): A
export function pipe<A, B>(a: A, ab: (a: A) => B): B
export function pipe<A, B, C>(a: A, ab: (a: A) => B, bc: (b: B) => C): C
export function pipe<A, B, C, D>(a: A, ab: (a: A) => B, bc: (b: B) => C, cd: (c: C) => D): D
export function pipe(a: unknown, ...fns: Array<(x: unknown) => unknown>): unknown {
  return fns.reduce((acc, f) => f(acc), a)
}

export const O = {
  fromNullable: <A>(a: A | null | undefined): Option<A> => none,
  map:
    <A, B>(f: (a: A) => B) =>
    (o: Option<A>): Option<B> =>
      none,
  flatMap:
    <A, B>(f: (a: A) => Option<B>) =>
    (o: Option<A>): Option<B> =>
      none,
  getOrElse:
    <B>(onNone: () => B) =>
    <A>(o: Option<A>): A | B =>
      onNone(),
  match:
    <A, B>(onNone: () => B, onSome: (a: A) => B) =>
    (o: Option<A>): B =>
      onNone(),
}

export const R = {
  map:
    <A, B>(f: (a: A) => B) =>
    <E>(r: Result<A, E>): Result<B, E> =>
      r.ok ? r : r,
  mapError:
    <E, F>(f: (e: E) => F) =>
    <A>(r: Result<A, E>): Result<A, F> =>
      r.ok ? r : err(f(r.error)),
  flatMap:
    <A, B, F>(f: (a: A) => Result<B, F>) =>
    <E>(r: Result<A, E>): Result<B, E | F> =>
      r.ok ? r : r,
  getOrElse:
    <E, B>(onErr: (e: E) => B) =>
    <A>(r: Result<A, E>): A | B =>
      r.ok ? r.value : onErr(r.error),
  match:
    <A, E, B>(onErr: (e: E) => B, onOk: (a: A) => B) =>
    (r: Result<A, E>): B =>
      r.ok ? onOk(r.value) : onErr(r.error),
  fromOption:
    <E>(onNone: () => E) =>
    <A>(o: Option<A>): Result<A, E> =>
      err(onNone()),
}

export interface RawWebhook {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}

export type VerifyError =
  | { readonly _tag: "UnknownSource"; readonly source: string }
  | { readonly _tag: "MissingSignature" }
  | { readonly _tag: "BadSignature" }

export const sign = (secret: string, body: string): string => `${secret}:${body.length}`

export const findSecret = (secrets: Readonly<Record<string, string>>, source: string): Option<string> => none

export const verify =
  (secrets: Readonly<Record<string, string>>) =>
  (w: RawWebhook): Result<RawWebhook, VerifyError> =>
    ok(w)
