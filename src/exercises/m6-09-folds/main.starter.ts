// Relay's routing rules are a tree (lesson 3). evaluate and describe both walk it the same way,
// and every new walk meant copying the recursion. Write the recursion once as foldRule, and
// express the walks as handlers. Then fold a log of job events into per-source stats.
//
// Rules:
// - foldRule(handlers)(rule) replaces every node by the handler for its case. Children are folded
//   first: and/or get the array of folded children, not gets the folded child, the leaves get their
//   fields. foldRule does not recurse into anything the handlers return.
// - evaluate(webhook) is a fold to boolean: same meaning as lesson 3 (empty And true, empty Or false,
//   header names compared lowercase, a missing header never matches).
// - describe is a fold to string: `source = github`, `header x-event = push`, `not <inner>`,
//   `(<a> and <b>)`, `(<a> or <b>)`, empty And `true`, empty Or `false`.
// - countLeaves is a fold to number: SourceIs and HeaderEquals count 1, everything else sums its children.
// - statsBySource(events) folds events with reduce into a Record from source to SourceStats, without
//   mutating anything. Queued: queued + 1. Started: queued - 1, running + 1. Succeeded: running - 1,
//   succeeded + 1. Failed: running - 1, failed + 1. No clamping: the counts follow the events.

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
  return () => handlers.sourceIs("todo")
}

export const evaluate = (_webhook: RawWebhook): ((rule: Rule) => boolean) => () => false

export const describe: (rule: Rule) => string = () => "?"

export const countLeaves: (rule: Rule) => number = () => 0

export function statsBySource(_events: readonly JobEvent[]): Readonly<Record<string, SourceStats>> {
  return {}
}
