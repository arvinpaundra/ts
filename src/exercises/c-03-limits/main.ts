export class Semaphore {
  #active = 0
  readonly #queue: (() => void)[] = []

  constructor(readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error("limit must be at least 1")
  }

  get inFlight(): number {
    return this.#active
  }

  get waiting(): number {
    return this.#queue.length
  }

  async acquire(): Promise<() => void> {
    if (this.#active < this.limit) this.#active++
    else await new Promise<void>((resolve) => this.#queue.push(resolve))
    let released = false
    return () => {
      if (released) return
      released = true
      const next = this.#queue.shift()
      if (next === undefined) this.#active--
      else next()
    }
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    const release = await this.acquire()
    try {
      return await task()
    } finally {
      release()
    }
  }
}

export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("limit must be at least 1")
  const results = new Array<R>(items.length)
  const entries = items.entries()
  let failed = false
  async function worker(): Promise<void> {
    while (!failed) {
      const next = entries.next()
      if (next.done) return
      const [index, item] = next.value
      try {
        results[index] = await fn(item, index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export class KeyedLimiter {
  readonly #semaphores = new Map<string, Semaphore>()

  constructor(readonly limitPerKey: number) {}

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    let semaphore = this.#semaphores.get(key)
    if (semaphore === undefined) {
      semaphore = new Semaphore(this.limitPerKey)
      this.#semaphores.set(key, semaphore)
    }
    return semaphore.run(task)
  }
}
