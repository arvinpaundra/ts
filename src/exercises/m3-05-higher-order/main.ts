
export function once<A extends unknown[], R>(f: (...args: A) => R): (...args: A) => R {
  let box: { readonly value: R } | undefined
  return (...args) => {
    if (box === undefined) box = { value: f(...args) }
    return box.value
  }
}

export function memoize<A, R>(f: (a: A) => R, key: (a: A) => string = String): (a: A) => R {
  const cache = new Map<string, { readonly value: R }>()
  return (a) => {
    const k = key(a)
    const hit = cache.get(k)
    if (hit !== undefined) return hit.value
    const value = f(a)
    cache.set(k, { value })
    return value
  }
}

export function withCount<A extends unknown[], R>(
  f: (...args: A) => R,
): { readonly fn: (...args: A) => R; count(): number } {
  let calls = 0
  return {
    fn: (...args) => {
      calls += 1
      return f(...args)
    },
    count: () => calls,
  }
}

export const backoff =
  (baseMs: number) =>
  (factor: number) =>
  (attempt: number): number =>
    baseMs * factor ** attempt
