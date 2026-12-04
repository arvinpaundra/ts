export type Result<A, E = Error> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }

export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export function indexById<T extends { readonly id: string }>(items: readonly T[]): Map<string, T> {
  const index = new Map<string, T>()
  for (const item of items) index.set(item.id, item)
  return index
}

export function tryParse<A>(text: string, parse: (data: unknown) => A): Result<A, Error> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return err(e instanceof SyntaxError ? e : new SyntaxError(String(e)))
  }
  try {
    return ok(parse(data))
  } catch (e) {
    return err(e instanceof Error ? e : new Error(String(e)))
  }
}
