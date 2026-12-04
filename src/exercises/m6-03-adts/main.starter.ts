// Relay routes a webhook to a target when a rule matches. Rules are data: they come from a config
// file, get printed in the admin UI, and are evaluated on every request. Model them as a sum type
// and write the two functions over it with exhaustive switches.
//
// Rules:
// - evaluate(rule, webhook): And is true when every sub-rule is true (an empty And is true).
//   Or is true when any is true (an empty Or is false). Not negates. SourceIs compares
//   webhook.source exactly. HeaderEquals compares webhook.headers[name.toLowerCase()] to value
//   (incoming header names are already lowercase). A missing header never equals anything.
// - describe(rule) renders text: SourceIs -> `source = github`, HeaderEquals -> `header x-event = push`,
//   Not -> `not <inner>`, And -> `(<a> and <b> and ...)`, Or -> `(<a> or <b> or ...)`.
//   An empty And describes as `true`, an empty Or as `false`.
// - fromFlags(flags) turns the old two-boolean job flags into a JobState, or returns undefined for
//   the combination that cannot happen. Neither flag is Pending, only running is Running, only
//   failed is Failed.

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

export interface JobFlags {
  readonly running: boolean
  readonly failed: boolean
}
export type JobState =
  | { readonly _tag: "Pending" }
  | { readonly _tag: "Running" }
  | { readonly _tag: "Failed" }

export function evaluate(_rule: Rule, _webhook: RawWebhook): boolean {
  return false
}

export function describe(_rule: Rule): string {
  return "?"
}

export function fromFlags(_flags: JobFlags): JobState | undefined {
  return undefined
}
