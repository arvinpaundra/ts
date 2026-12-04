// Relay lists upstream jobs one page at a time. The starter loads every page up front into an array,
// even when the caller wants three jobs. Make the helpers lazy: nothing runs until the caller asks.
//
// Rules:
// - take(xs, n) yields at most the first n items of any iterable, then stops. It does not read
//   item n + 1. take(xs, 0) yields nothing.
// - chunk(xs, size) yields arrays of `size` items. The last chunk may be shorter. If size < 1 it
//   throws "chunk size must be at least 1" (when the generator first runs, i.e. on the first next()).
// - paginate(fetchPage) calls fetchPage(null) for the first page, then fetchPage(next) while the
//   previous page's `next` cursor is not null. It yields the items one by one. It must NOT fetch a
//   page until the caller has consumed every item of the page before it.
// - collect(xs, limit?) gathers an async iterable into an array. With a limit it stops after that many
//   items and does not ask for more.
// - Types: chunk returns Generator<T[], void, unknown>; paginate returns AsyncGenerator<T, void, unknown>.

export function take(xs: Iterable<any>, n: number): any[] {
  return [...xs].slice(0, n)
}

export function chunk(xs: Iterable<any>, size: number): any[] {
  if (size < 1) throw new Error("chunk size must be at least 1")
  const all = [...xs]
  const out: any[] = []
  for (let i = 0; i < all.length; i += size) out.push(all.slice(i, i + size))
  return out
}

export interface Page<T> {
  readonly items: readonly T[]
  readonly next: string | null
}

export async function paginate(fetchPage: (cursor: string | null) => Promise<Page<any>>): Promise<any> {
  const all: any[] = []
  let cursor: string | null = null
  do {
    const page: Page<any> = await fetchPage(cursor)
    all.push(...page.items)
    cursor = page.next
  } while (cursor !== null)
  return all
}

export async function collect(xs: any, limit?: number): Promise<any[]> {
  const out: any[] = []
  for await (const x of xs) out.push(x)
  return limit === undefined ? out : out.slice(0, limit)
}
