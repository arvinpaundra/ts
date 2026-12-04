
export function* take<T>(xs: Iterable<T>, n: number): Generator<T, void, unknown> {
  if (n <= 0) return
  let seen = 0
  for (const x of xs) {
    yield x
    if (++seen >= n) return
  }
}

export function* chunk<T>(xs: Iterable<T>, size: number): Generator<T[], void, unknown> {
  if (size < 1) throw new Error("chunk size must be at least 1")
  let current: T[] = []
  for (const x of xs) {
    current.push(x)
    if (current.length === size) {
      yield current
      current = []
    }
  }
  if (current.length > 0) yield current
}

export interface Page<T> {
  readonly items: readonly T[]
  readonly next: string | null
}

export async function* paginate<T>(
  fetchPage: (cursor: string | null) => Promise<Page<T>>,
): AsyncGenerator<T, void, unknown> {
  let cursor: string | null = null
  do {
    const page: Page<T> = await fetchPage(cursor)
    yield* page.items
    cursor = page.next
  } while (cursor !== null)
}

export async function collect<T>(xs: AsyncIterable<T>, limit?: number): Promise<T[]> {
  const out: T[] = []
  if (limit !== undefined && limit <= 0) return out
  for await (const x of xs) {
    out.push(x)
    if (limit !== undefined && out.length >= limit) break
  }
  return out
}
