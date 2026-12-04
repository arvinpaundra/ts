// `relay config --explain` prints every setting and where it came from:
//   port = 3000 (env PORT)
//   queue = redis:6379 (flag --queue)
//   timeout = 5000 (default)
// Fix the type errors, then make the tests pass.
//
// Rule: the flag wins over the environment variable, which wins over the default.

export type Source =
  | { readonly from: "env"; readonly variable: string }
  | { readonly from: "flag"; readonly flag: string }
  | { readonly from: "default" }

export type Setting = { readonly key: string; readonly value: string } & { readonly source: Source }

export interface Inputs {
  readonly env: Record<string, string | undefined>
  readonly flags: Record<string, string | undefined>
}

export interface Spec {
  readonly key: string
  readonly variable: string
  readonly flag: string
  readonly fallback: string
}

export function pick(inputs: Inputs, spec: Spec): Setting {
  const { key, variable, flag, fallback } = spec
  const fromEnv = inputs.env[variable]
  if (fromEnv !== undefined) return { key, value: fromEnv, source: { from: "env", variable } }
  const fromFlag = inputs.flags[flag]
  if (fromFlag !== undefined) return { key, value: fromFlag, source: { from: "flag" } }
  return { key, value: fallback, source: { from: "default" } }
}

export function explain(setting: Setting): string {
  return `${setting.key} = ${setting.value} (${setting.source.from} ${setting.source.variable})`
}
