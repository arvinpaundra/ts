// When Relay reloads its config it logs what changed. The helpers below take `string` keys and return
// `any`, so a typo like "prot" compiles and every result loses its type. Tie each key to its object
// with `keyof`, and let the return types follow.
//
// Rules:
// - get(obj, key) returns obj[key]. The key must be a key of obj; the result has that property's type.
// - pluck(items, key) returns the key's value from each item, in order.
// - changedKeys(before, after) returns the keys of `before` whose value differs from `after`, compared
//   shallowly with Object.is, in the order of before's keys.
// - pick(obj, keys) returns a new object with only those keys. Its type is Pick<T, K>.

export function get(obj: any, key: string): any {
  return obj[key]
}

export function pluck(items: readonly any[], key: string): any[] {
  return items.map((item) => item[key])
}

export function changedKeys(before: any, after: any): string[] {
  return Object.keys(before).filter((key) => !Object.is(before[key], after[key]))
}

export function pick(obj: any, keys: readonly string[]): any {
  const out: any = {}
  for (const key of keys) out[key] = obj[key]
  return out
}
