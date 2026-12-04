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
  order: ["start", "end", "promise", "microtask", "timeout"],
  awaiting: ["f1", "after f()", "f2", "then", "done"],
  chains: ["sync", "a1", "b1", "a2", "b2"],
  timers: ["t1", "t1 micro", "t2"],
}

export function yieldEvery(n: number, yielder: () => Promise<void> = macrotask): () => Promise<void> {
  if (!Number.isInteger(n) || n < 1) throw new Error("n must be at least 1")
  let calls = 0
  return () => (++calls % n === 0 ? yielder() : Promise.resolve())
}

export async function processAll<T, R>(items: readonly T[], work: (item: T) => R, every: number): Promise<R[]> {
  const tick = yieldEvery(every)
  const out: R[] = []
  for (const item of items) {
    out.push(work(item))
    await tick()
  }
  return out
}
