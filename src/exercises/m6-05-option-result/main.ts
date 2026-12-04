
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
  fromNullable: <A>(a: A | null | undefined): Option<A> => (a === null || a === undefined ? none : some(a)),
  map:
    <A, B>(f: (a: A) => B) =>
    (o: Option<A>): Option<B> =>
      o._tag === "Some" ? some(f(o.value)) : none,
  flatMap:
    <A, B>(f: (a: A) => Option<B>) =>
    (o: Option<A>): Option<B> =>
      o._tag === "Some" ? f(o.value) : none,
  getOrElse:
    <B>(onNone: () => B) =>
    <A>(o: Option<A>): A | B =>
      o._tag === "Some" ? o.value : onNone(),
  match:
    <A, B>(onNone: () => B, onSome: (a: A) => B) =>
    (o: Option<A>): B =>
      o._tag === "Some" ? onSome(o.value) : onNone(),
}

export const R = {
  map:
    <A, B>(f: (a: A) => B) =>
    <E>(r: Result<A, E>): Result<B, E> =>
      r.ok ? ok(f(r.value)) : r,
  mapError:
    <E, F>(f: (e: E) => F) =>
    <A>(r: Result<A, E>): Result<A, F> =>
      r.ok ? r : err(f(r.error)),
  flatMap:
    <A, B, F>(f: (a: A) => Result<B, F>) =>
    <E>(r: Result<A, E>): Result<B, E | F> =>
      r.ok ? f(r.value) : r,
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
      o._tag === "Some" ? ok(o.value) : err(onNone()),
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

export const findSecret = (secrets: Readonly<Record<string, string>>, source: string): Option<string> =>
  O.fromNullable(secrets[source])

export const verify =
  (secrets: Readonly<Record<string, string>>) =>
  (w: RawWebhook): Result<RawWebhook, VerifyError> =>
    pipe(
      findSecret(secrets, w.source),
      R.fromOption((): VerifyError => ({ _tag: "UnknownSource", source: w.source })),
      R.flatMap((secret) =>
        pipe(
          O.fromNullable(w.headers["x-signature"]),
          R.fromOption((): VerifyError => ({ _tag: "MissingSignature" })),
          R.flatMap((sig): Result<RawWebhook, VerifyError> =>
            sig === sign(secret, w.body) ? ok(w) : err({ _tag: "BadSignature" }),
          ),
        ),
      ),
    )
