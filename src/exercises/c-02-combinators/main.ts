export interface Target {
  readonly name: string
  send(body: string): Promise<number>
}

export interface Report {
  readonly delivered: readonly string[]
  readonly failed: readonly { readonly name: string; readonly reason: string }[]
}

const describe = (reason: unknown): string => (reason instanceof Error ? reason.message : String(reason))

export async function deliverAll(targets: readonly Target[], body: string): Promise<Report> {
  const results = await Promise.allSettled(targets.map((t) => t.send(body)))
  const delivered: string[] = []
  const failed: { name: string; reason: string }[] = []
  results.forEach((r, i) => {
    const name = targets[i]?.name ?? `target ${i}`
    if (r.status === "fulfilled") delivered.push(name)
    else failed.push({ name, reason: describe(r.reason) })
  })
  return { delivered, failed }
}

export interface Mirror {
  readonly name: string
  ping(): Promise<void>
}

export class NoHealthyMirror extends Error {
  constructor(readonly errors: readonly unknown[]) {
    super(`no healthy mirror (${errors.length} tried)`)
  }
}

export async function firstHealthy(mirrors: readonly Mirror[]): Promise<string> {
  try {
    return await Promise.any(mirrors.map(async (m) => (await m.ping(), m.name)))
  } catch (e) {
    throw new NoHealthyMirror(e instanceof AggregateError ? e.errors : [e])
  }
}

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false }

export function orTimeout<T>(task: Promise<T>, timedOut: Promise<void>): Promise<Outcome<T>> {
  return Promise.race([
    task.then((value): Outcome<T> => ({ ok: true, value })),
    timedOut.then((): Outcome<T> => ({ ok: false })),
  ])
}

export function both<A, B>(a: () => Promise<A>, b: () => Promise<B>): Promise<readonly [A, B]> {
  return Promise.all([a(), b()])
}
