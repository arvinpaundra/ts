// M3 used Pick, Partial, Record, ReturnType, Parameters and Awaited without asking how they work.
// Build them yourself. Each My* type below is a placeholder that is too loose; the tests compare
// your type to the built-in one on Relay's own types, so a type that is almost right still fails.
//
// Rules:
// - MyPartial / MyRequired / MyReadonly map over every key of T. Partial adds `?`, Required removes
//   it, Readonly adds `readonly`.
// - MyPick<T, K> keeps the keys K of T. K must be keys of T. MyRecord<K, V> maps every key in K to V.
// - MyExclude<T, U> removes the members of T that are assignable to U. MyExtract<T, U> keeps them.
// - MyOmit<T, K> removes the keys K from T. K may be any key type, even one T lacks.
// - MyNonNullable<T> removes null and undefined from T.
// - MyReturnType<F> and MyParameters<F> read a function type.
// - MyAwaited<T> unwraps a Promise all the way down: Promise<Promise<number>> becomes number.
//   null and undefined stay as they are. A union is handled member by member.
// - override(base, patch) returns a copy of base with the keys in patch replaced. patch is a
//   MyPartial<T>; the result is a MyReadonly<T>.
// - pickKeys(obj, keys) returns a new object with only those keys. Its type is MyPick<T, K>.

export type MyPartial<T> = T
export type MyRequired<T> = T
export type MyReadonly<T> = T
export type MyPick<T, K extends keyof T> = T
export type MyRecord<K extends PropertyKey, V> = Record<string, V>
export type MyExclude<T, U> = T
export type MyExtract<T, U> = T
export type MyOmit<T, K extends PropertyKey> = T
export type MyNonNullable<T> = T
export type MyReturnType<F extends (...args: never) => unknown> = unknown
export type MyParameters<F extends (...args: never) => unknown> = unknown[]
export type MyAwaited<T> = T

export function override<T extends object>(base: T, patch: MyPartial<T>): MyReadonly<T> {
  return { ...base, ...patch }
}

export function pickKeys<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): MyPick<T, K> {
  const out: Partial<T> = {}
  for (const key of keys) out[key] = obj[key]
  return out as MyPick<T, K>
}
