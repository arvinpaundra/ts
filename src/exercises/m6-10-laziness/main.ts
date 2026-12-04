
export const lazy = <A>(thunk: () => A): (() => A) => {
  let state: { readonly value: A } | undefined
  return () => {
    if (state === undefined) state = { value: thunk() }
    return state.value
  }
}

export const map =
  <A, B>(f: (a: A) => B) =>
  function* (xs: Iterable<A>): Generator<B, void, unknown> {
    for (const x of xs) yield f(x)
  }

export const filter =
  <A>(pred: (a: A) => boolean) =>
  function* (xs: Iterable<A>): Generator<A, void, unknown> {
    for (const x of xs) if (pred(x)) yield x
  }

export const take =
  <A>(n: number) =>
  function* (xs: Iterable<A>): Generator<A, void, unknown> {
    if (n <= 0) return
    let seen = 0
    for (const x of xs) {
      yield x
      if (++seen >= n) return
    }
  }

export const toArray = <A>(xs: Iterable<A>): A[] => [...xs]

export function* backoffSchedule(baseMs: number, factor = 2): Generator<number, never, unknown> {
  let delay = baseMs
  while (true) {
    yield delay
    delay *= factor
  }
}

export const capAt = (maxMs: number) => map((ms: number) => Math.min(ms, maxMs))
