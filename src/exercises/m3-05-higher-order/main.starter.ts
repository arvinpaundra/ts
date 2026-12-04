// Relay wraps the functions it calls on flaky services: run a setup step once, cache a lookup, count
// calls for metrics, compute retry delays. Each wrapper must hand back a function with exactly the
// same signature as the one it wraps, so callers lose no type information. The starter types the
// wrappers as `Function` and `any`, so every call site loses its types. tsc reports errors in the
// tests. Make the wrappers generic, then make the tests pass.
//
// Rules:
// - once(f): calls f on the first call and returns that same result on every later call. Later
//   arguments are ignored and f is not called again.
// - memoize(f, key?): for a single-argument f. Calls f once per distinct key (key defaults to
//   String) and returns the cached result afterwards. A result of undefined is cached too.
// - withCount(f): returns { fn, count }. fn behaves like f and has the same type. count() is the
//   number of times fn has been called.
// - backoff(baseMs)(factor)(attempt): baseMs * factor ** attempt, with attempt starting at 0.

export function once(f: Function): Function {
  let done = false
  let result: any
  return (...args: any[]) => {
    if (!done) {
      done = true
      result = f(...args)
    }
    return result
  }
}

export function memoize(f: Function, key: (a: any) => string = String): Function {
  const cache = new Map<string, any>()
  return (a: any) => {
    const k = key(a)
    if (!cache.has(k)) cache.set(k, f(a))
    return cache.get(k)
  }
}

export function withCount(f: Function): { fn: Function; count(): number } {
  let calls = 0
  return {
    fn: (...args: any[]) => {
      calls += 1
      return f(...args)
    },
    count: () => calls,
  }
}

export const backoff = (baseMs: number) => (factor: number) => (attempt: number): number => 0
