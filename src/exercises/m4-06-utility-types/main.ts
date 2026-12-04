export type MyPartial<T> = { [K in keyof T]?: T[K] }
export type MyRequired<T> = { [K in keyof T]-?: T[K] }
export type MyReadonly<T> = { readonly [K in keyof T]: T[K] }
export type MyPick<T, K extends keyof T> = { [P in K]: T[P] }
export type MyRecord<K extends PropertyKey, V> = { [P in K]: V }
export type MyExclude<T, U> = T extends U ? never : T
export type MyExtract<T, U> = T extends U ? T : never
export type MyOmit<T, K extends PropertyKey> = MyPick<T, MyExclude<keyof T, K>>
export type MyNonNullable<T> = T extends null | undefined ? never : T
export type MyReturnType<F extends (...args: never) => unknown> = F extends (...args: never) => infer R ? R : never
export type MyParameters<F extends (...args: never) => unknown> = F extends (...args: infer P) => unknown ? P : never
export type MyAwaited<T> = T extends PromiseLike<infer V> ? MyAwaited<V> : T

export function override<T extends object>(base: T, patch: MyPartial<T>): MyReadonly<T>
export function override(base: object, patch: object): object {
  return { ...base, ...patch }
}

export function pickKeys<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): MyPick<T, K>
export function pickKeys(obj: Record<PropertyKey, unknown>, keys: readonly PropertyKey[]): Record<PropertyKey, unknown> {
  const out: Record<PropertyKey, unknown> = {}
  for (const key of keys) out[key] = obj[key]
  return out
}
