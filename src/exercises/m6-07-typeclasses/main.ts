
export interface Eq<A> {
  readonly equals: (a: A, b: A) => boolean
}
export interface Ord<A> extends Eq<A> {
  readonly compare: (a: A, b: A) => -1 | 0 | 1
}
export interface Semigroup<A> {
  readonly concat: (a: A, b: A) => A
}
export interface Monoid<A> extends Semigroup<A> {
  readonly empty: A
}

export const eqString: Eq<string> = { equals: (a, b) => a === b }
export const ordNumber: Ord<number> = {
  equals: (a, b) => a === b,
  compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
}
export const ordString: Ord<string> = {
  equals: (a, b) => a === b,
  compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
}

export const contramapEq = <A, B>(eq: Eq<A>, f: (b: B) => A): Eq<B> => ({
  equals: (x, y) => eq.equals(f(x), f(y)),
})

export const contramap = <A, B>(ord: Ord<A>, f: (b: B) => A): Ord<B> => ({
  equals: (x, y) => ord.equals(f(x), f(y)),
  compare: (x, y) => ord.compare(f(x), f(y)),
})

export const reverse = <A>(ord: Ord<A>): Ord<A> => ({
  equals: ord.equals,
  compare: (x, y) => ord.compare(y, x),
})

export const ordMonoid = <A>(): Monoid<Ord<A>> => ({
  empty: { equals: () => true, compare: () => 0 },
  concat: (x, y) => ({
    equals: (a, b) => x.equals(a, b) && y.equals(a, b),
    compare: (a, b) => {
      const first = x.compare(a, b)
      return first !== 0 ? first : y.compare(a, b)
    },
  }),
})

export const sortBy =
  <A>(ord: Ord<A>) =>
  (xs: readonly A[]): A[] =>
    xs.toSorted(ord.compare)

export const concatAll =
  <A>(m: Monoid<A>) =>
  (xs: readonly A[]): A =>
    xs.reduce(m.concat, m.empty)

export const sumMonoid: Monoid<number> = { empty: 0, concat: (a, b) => a + b }
export const maxMonoid: Monoid<number> = { empty: -Infinity, concat: (a, b) => Math.max(a, b) }

export interface QueuedJob {
  readonly id: string
  readonly priority: number
  readonly queuedAt: number
}
export interface SourceStats {
  readonly received: number
  readonly failed: number
  readonly slowestMs: number
}

export const ordJob: Ord<QueuedJob> = concatAll(ordMonoid<QueuedJob>())([
  reverse(contramap(ordNumber, (j: QueuedJob) => j.priority)),
  contramap(ordNumber, (j: QueuedJob) => j.queuedAt),
  contramap(ordString, (j: QueuedJob) => j.id),
])

export const statsMonoid: Monoid<SourceStats> = {
  empty: { received: sumMonoid.empty, failed: sumMonoid.empty, slowestMs: maxMonoid.empty },
  concat: (a, b) => ({
    received: sumMonoid.concat(a.received, b.received),
    failed: sumMonoid.concat(a.failed, b.failed),
    slowestMs: maxMonoid.concat(a.slowestMs, b.slowestMs),
  }),
}

export const recordMonoid = <A>(m: Semigroup<A>): Monoid<Readonly<Record<string, A>>> => ({
  empty: {},
  concat: (left, right) => {
    const out: Record<string, A> = { ...left }
    for (const [key, value] of Object.entries(right)) {
      const current = out[key]
      out[key] = current === undefined ? value : m.concat(current, value)
    }
    return out
  },
})
