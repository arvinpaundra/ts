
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

export function evaluate(rule: Rule, webhook: RawWebhook): boolean {
  switch (rule._tag) {
    case "And":
      return rule.rules.every((r) => evaluate(r, webhook))
    case "Or":
      return rule.rules.some((r) => evaluate(r, webhook))
    case "Not":
      return !evaluate(rule.rule, webhook)
    case "SourceIs":
      return webhook.source === rule.source
    case "HeaderEquals":
      return webhook.headers[rule.name.toLowerCase()] === rule.value
  }
}

export function describe(rule: Rule): string {
  switch (rule._tag) {
    case "And":
      return rule.rules.length === 0 ? "true" : `(${rule.rules.map(describe).join(" and ")})`
    case "Or":
      return rule.rules.length === 0 ? "false" : `(${rule.rules.map(describe).join(" or ")})`
    case "Not":
      return `not ${describe(rule.rule)}`
    case "SourceIs":
      return `source = ${rule.source}`
    case "HeaderEquals":
      return `header ${rule.name} = ${rule.value}`
  }
}

export function fromFlags(flags: JobFlags): JobState | undefined {
  if (flags.running && flags.failed) return undefined
  if (flags.running) return { _tag: "Running" }
  if (flags.failed) return { _tag: "Failed" }
  return { _tag: "Pending" }
}
