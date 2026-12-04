// Relay shows the queue ordered and the dashboard merges stats from many workers. Both used to be
// hand-written loops. Here the same ideas are small interfaces ("typeclasses") passed explicitly:
// Eq (are two values the same?), Ord (which comes first?), Semigroup (combine two) and Monoid
// (combine, with a neutral value). Everything is pure; no mutation of the inputs.
//
// Rules:
// - contramap(ord, f): an Ord<B> that compares b1, b2 by comparing f(b1), f(b2) with ord.
//   contramapEq does the same for Eq.
// - reverse(ord): the opposite order (equal stays equal).
// - ordMonoid<A>(): a Monoid<Ord<A>>. concat(x, y) compares with x and only when x says 0 uses y.
//   empty says 0 for every pair.
// - sortBy(ord)(xs): a NEW array sorted by ord. The input is not changed. Sorting is stable.
// - concatAll(m)(xs): combine all of xs with m.concat, starting from m.empty. [] gives m.empty.
// - sumMonoid (empty 0), maxMonoid (empty -Infinity).
// - ordJob: higher priority first, then older queuedAt first, then smaller id first.
// - statsMonoid: received and failed are added, slowestMs takes the max. Its empty is
//   { received: 0, failed: 0, slowestMs: -Infinity }.
// - recordMonoid(m): Monoid of records keyed by string. Keys present in both sides are combined
//   with m.concat(left, right). Keys in one side are kept. Inputs are not changed.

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
  equals: () => false,
  compare: () => 0,
})

export const reverse = <A>(ord: Ord<A>): Ord<A> => ord

export const ordMonoid = <A>(): Monoid<Ord<A>> => ({
  empty: { equals: () => true, compare: () => 0 },
  concat: (x, y) => x,
})

export const sortBy =
  <A>(ord: Ord<A>) =>
  (xs: readonly A[]): A[] =>
    [...xs]

export const concatAll =
  <A>(m: Monoid<A>) =>
  (xs: readonly A[]): A =>
    m.empty

export const sumMonoid: Monoid<number> = { empty: 0, concat: (a) => a }
export const maxMonoid: Monoid<number> = { empty: 0, concat: (a) => a }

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

export const ordJob: Ord<QueuedJob> = contramap(ordNumber, (j: QueuedJob) => j.queuedAt)

export const statsMonoid: Monoid<SourceStats> = {
  empty: { received: 0, failed: 0, slowestMs: 0 },
  concat: (a) => a,
}

export const recordMonoid = <A>(m: Semigroup<A>): Monoid<Readonly<Record<string, A>>> => ({
  empty: {},
  concat: (left) => left,
})
