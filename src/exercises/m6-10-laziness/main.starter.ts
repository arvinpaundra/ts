// Relay plans retries before it needs them. A retry schedule is "wait 100ms, then 200ms, then
// 400ms ..." with no end, and a report on a big batch of events should only touch as many events
// as the caller reads. Laziness delays work until a value is needed, and often avoids it entirely.
//
// Rules:
// - lazy(thunk): returns a function that runs thunk the first time it is called and then returns
//   that same result every time. thunk never runs if the function is never called. If thunk
//   throws, the error passes through and nothing is cached: the next call runs thunk again.
// - map(f), filter(pred), take(n): data-last, so they work with pipe. Each takes an Iterable and
//   returns a generator. Nothing is pulled from the source until the result is read.
//   take(n) pulls exactly n items from the source: it must not pull an (n+1)th to find out that
//   it is done. take(0) pulls nothing.
// - toArray(xs): read a finite iterable into an array.
// - backoffSchedule(baseMs, factor): an infinite generator: baseMs, baseMs*factor,
//   baseMs*factor^2, ... Use take(n) to get a finite plan.
// - capAt(maxMs): a map step that limits each delay to maxMs.

// TODO: compute on the first call only, then reuse the result.
export const lazy = <A>(thunk: () => A): (() => A) => thunk

export const map =
  <A, B>(f: (a: A) => B) =>
  function* (xs: Iterable<A>): Generator<B, void, unknown> {
    void f
    void xs
  }

export const filter =
  <A>(pred: (a: A) => boolean) =>
  function* (xs: Iterable<A>): Generator<A, void, unknown> {
    void pred
    void xs
  }

export const take =
  <A>(n: number) =>
  function* (xs: Iterable<A>): Generator<A, void, unknown> {
    void n
    void xs
  }

export const toArray = <A>(xs: Iterable<A>): A[] => [...xs]

export function* backoffSchedule(baseMs: number, factor = 2): Generator<number, never, unknown> {
  void baseMs
  void factor
  while (true) yield 0
}

export const capAt = (maxMs: number) => map((ms: number) => Math.min(ms, maxMs))
