// Relay calls flaky services and parses what they return. M2's result union was written for one
// event type. Make one reusable, type-preserving Result, and make the helpers generic so callers
// keep their types instead of getting `unknown` back.
//
// Rules:
// - Result<A, E = Error> is { ok: true, value: A } or { ok: false, error: E }. E defaults to Error.
// - ok(value) returns Result<A, never>. err(error) returns Result<never, E>.
// - indexById(items) returns a Map from each item's `id` to the item. Items must have a string `id`;
//   anything else must not compile. The Map keeps the item type.
// - tryParse(text, parse) runs JSON.parse, then `parse` on the data. Bad JSON gives err(SyntaxError).
//   If `parse` throws an Error, the result is err(that Error). Otherwise ok(parse's return value).

export type Result =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: unknown }

export const ok = (value: unknown): Result => ({ ok: true, value })
export const err = (error: unknown): Result => ({ ok: false, error })

export function indexById(items: readonly any[]): Map<string, any> {
  const index = new Map<string, any>()
  for (const item of items) index.set(item.id, item)
  return index
}

export function tryParse(text: string, parse: (data: unknown) => unknown): Result {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return err(e)
  }
  try {
    return ok(parse(data))
  } catch (e) {
    return err(e)
  }
}
