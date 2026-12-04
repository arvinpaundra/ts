// Relay's worker parses thousands of webhook bodies in a batch. While a sync loop runs, nothing else
// does: no incoming request, no timer. Learn the order the event loop runs things in, then write the
// helper that lets other work in between.
//
// Rules:
// - `predictions` holds, for each snippet below, the exact log it produces, in order. The tests run
//   the snippets for real and compare. Read the snippets, predict, then run the tests to check.
// - yieldEvery(n, yielder) returns a `tick` function. Calling tick() yields to the event loop (by
//   calling `yielder()` and returning its promise) on every nth call, and returns an already
//   resolved promise on the other calls. n below 1 throws Error("n must be at least 1").
// - processAll(items, work, every) runs `work` on each item in order, calling tick() after each
//   item, so a timer scheduled before the batch gets to run in the middle of it.

export const macrotask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

export const snippets = {
  order: async (): Promise<string[]> => {
    const log: string[] = []
    log.push("start")
    setTimeout(() => log.push("timeout"), 0)
    Promise.resolve().then(() => log.push("promise"))
    queueMicrotask(() => log.push("microtask"))
    log.push("end")
    await macrotask()
    return log
  },
  awaiting: async (): Promise<string[]> => {
    const log: string[] = []
    async function f() {
      log.push("f1")
      await null
      log.push("f2")
    }
    const p = f()
    log.push("after f()")
    Promise.resolve().then(() => log.push("then"))
    await p
    log.push("done")
    return log
  },
  chains: async (): Promise<string[]> => {
    const log: string[] = []
    Promise.resolve()
      .then(() => log.push("a1"))
      .then(() => log.push("a2"))
    Promise.resolve()
      .then(() => log.push("b1"))
      .then(() => log.push("b2"))
    log.push("sync")
    await macrotask()
    return log
  },
  timers: async (): Promise<string[]> => {
    const log: string[] = []
    setTimeout(() => {
      log.push("t1")
      Promise.resolve().then(() => log.push("t1 micro"))
    }, 0)
    setTimeout(() => log.push("t2"), 0)
    await macrotask()
    return log
  },
}

export type SnippetName = keyof typeof snippets

export const predictions: Record<SnippetName, readonly string[]> = {
  order: [],
  awaiting: [],
  chains: [],
  timers: [],
}

export function yieldEvery(n: number, yielder: () => Promise<void> = macrotask): () => Promise<void> {
  return () => Promise.resolve()
}

export async function processAll<T, R>(items: readonly T[], work: (item: T) => R, every: number): Promise<R[]> {
  return items.map(work)
}
