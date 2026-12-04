
export interface RawWebhook {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}

export type Rule =
  | { readonly _tag: "And"; readonly rules: readonly Rule[] }
  | { readonly _tag: "Or"; readonly rules: readonly Rule[] }
  | { readonly _tag: "Not"; readonly rule: Rule }
  | { readonly _tag: "SourceIs"; readonly source: string }
  | { readonly _tag: "HeaderEquals"; readonly name: string; readonly value: string }

export const and = (...rules: readonly Rule[]): Rule => ({ _tag: "And", rules })
export const or = (...rules: readonly Rule[]): Rule => ({ _tag: "Or", rules })
export const not = (rule: Rule): Rule => ({ _tag: "Not", rule })
export const sourceIs = (source: string): Rule => ({ _tag: "SourceIs", source })
export const headerEquals = (name: string, value: string): Rule => ({ _tag: "HeaderEquals", name, value })

export interface RuleHandlers<A> {
  readonly and: (results: readonly A[]) => A
  readonly or: (results: readonly A[]) => A
  readonly not: (result: A) => A
  readonly sourceIs: (source: string) => A
  readonly headerEquals: (name: string, value: string) => A
}

export type JobEvent =
  | { readonly _tag: "Queued"; readonly source: string }
  | { readonly _tag: "Started"; readonly source: string }
  | { readonly _tag: "Succeeded"; readonly source: string }
  | { readonly _tag: "Failed"; readonly source: string; readonly reason: string }

export interface SourceStats {
  readonly queued: number
  readonly running: number
  readonly succeeded: number
  readonly failed: number
}

export function foldRule<A>(handlers: RuleHandlers<A>): (rule: Rule) => A {
  const go = (rule: Rule): A => {
    switch (rule._tag) {
      case "And":
        return handlers.and(rule.rules.map(go))
      case "Or":
        return handlers.or(rule.rules.map(go))
      case "Not":
        return handlers.not(go(rule.rule))
      case "SourceIs":
        return handlers.sourceIs(rule.source)
      case "HeaderEquals":
        return handlers.headerEquals(rule.name, rule.value)
    }
  }
  return go
}

export const evaluate = (webhook: RawWebhook): ((rule: Rule) => boolean) =>
  foldRule<boolean>({
    and: (results) => results.every(Boolean),
    or: (results) => results.some(Boolean),
    not: (result) => !result,
    sourceIs: (source) => webhook.source === source,
    headerEquals: (name, value) => webhook.headers[name.toLowerCase()] === value,
  })

export const describe: (rule: Rule) => string = foldRule<string>({
  and: (parts) => (parts.length === 0 ? "true" : `(${parts.join(" and ")})`),
  or: (parts) => (parts.length === 0 ? "false" : `(${parts.join(" or ")})`),
  not: (part) => `not ${part}`,
  sourceIs: (source) => `source = ${source}`,
  headerEquals: (name, value) => `header ${name} = ${value}`,
})

const sum = (ns: readonly number[]): number => ns.reduce((a, b) => a + b, 0)

export const countLeaves: (rule: Rule) => number = foldRule<number>({
  and: sum,
  or: sum,
  not: (n) => n,
  sourceIs: () => 1,
  headerEquals: () => 1,
})

const zero: SourceStats = { queued: 0, running: 0, succeeded: 0, failed: 0 }

function step(stats: SourceStats, event: JobEvent): SourceStats {
  switch (event._tag) {
    case "Queued":
      return { ...stats, queued: stats.queued + 1 }
    case "Started":
      return { ...stats, queued: stats.queued - 1, running: stats.running + 1 }
    case "Succeeded":
      return { ...stats, running: stats.running - 1, succeeded: stats.succeeded + 1 }
    case "Failed":
      return { ...stats, running: stats.running - 1, failed: stats.failed + 1 }
  }
}

export function statsBySource(events: readonly JobEvent[]): Readonly<Record<string, SourceStats>> {
  return events.reduce<Readonly<Record<string, SourceStats>>>(
    (acc, event) => ({ ...acc, [event.source]: step(acc[event.source] ?? zero, event) }),
    {},
  )
}
