// Relay delivers each event to every subscribed target, reads from mirrors of its config store, and
// gives slow calls a deadline. Each case wants a different combinator, and the wrong one either
// loses results or hangs. The starter picks the wrong one in every function.
//
// Rules:
// - deliverAll(targets, body) calls send(body) on every target at once and never rejects. The report
//   lists the names that delivered (in target order) and, for each failure, { name, reason } where
//   reason is the Error's message (or String(value) for a non-Error).
// - firstHealthy(mirrors) pings all mirrors at once and resolves with the name of the first mirror
//   whose ping resolves. If every ping rejects (or there are no mirrors) it rejects with
//   NoHealthyMirror, whose message is "no healthy mirror (N tried)" and whose `errors` holds the reasons.
// - orTimeout(task, timedOut) resolves { ok: true, value } if task settles first, and { ok: false } if
//   `timedOut` resolves first. The value keeps the task's type.
// - both(a, b) starts a() and b() together and resolves with the tuple [A, B]: the types must stay
//   separate per position, not collapse into (A | B)[].

export interface Target {
  readonly name: string
  send(body: string): Promise<number>
}

export interface Report {
  readonly delivered: readonly string[]
  readonly failed: readonly { readonly name: string; readonly reason: string }[]
}

export async function deliverAll(targets: readonly Target[], body: string): Promise<Report> {
  await Promise.all(targets.map((t) => t.send(body)))
  return { delivered: targets.map((t) => t.name), failed: [] }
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
  const [first] = mirrors
  if (first === undefined) throw new NoHealthyMirror([])
  await Promise.race(mirrors.map((m) => m.ping()))
  return first.name
}

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false }

export function orTimeout<T>(task: Promise<T>, timedOut: Promise<void>): Promise<Outcome<T>> {
  return task.then((value) => ({ ok: true, value }))
}

export async function both(a: () => Promise<unknown>, b: () => Promise<unknown>): Promise<unknown[]> {
  const first = await a()
  return [first, await b()]
}
