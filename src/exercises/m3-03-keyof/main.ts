export function get<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]
}

export function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map((item) => item[key])
}

export function changedKeys<T extends object>(before: T, after: T): (keyof T)[] {
  const isKey = (key: string): key is Extract<keyof T, string> => key in before
  return Object.keys(before)
    .filter(isKey)
    .filter((key) => !Object.is(before[key], after[key]))
}

export function pick<T, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K>
export function pick(obj: Record<PropertyKey, unknown>, keys: readonly PropertyKey[]): Record<PropertyKey, unknown> {
  const out: Record<PropertyKey, unknown> = {}
  for (const key of keys) out[key] = obj[key]
  return out
}
