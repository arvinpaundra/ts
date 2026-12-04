export type Env = Record<string, string | undefined>

export function readEnv(env: Env, name: string): string | undefined
export function readEnv(env: Env, name: string, fallback: string): string
export function readEnv(env: Env, name: string, fallback: number): number
export function readEnv(env: Env, name: string, fallback?: string | number): string | number | undefined {
  const raw = env[name]
  if (raw === undefined) return fallback
  if (typeof fallback !== "number") return raw
  const n = Number(raw)
  if (raw.trim() === "" || Number.isNaN(n)) throw new Error(`${name} must be a number, got ${raw}`)
  return n
}

export function requireEnv(env: Env, ...names: string[]): string[] {
  const missing = names.filter((name) => env[name] === undefined)
  if (missing.length > 0) throw new Error(`missing environment variables: ${missing.join(", ")}`)
  return names.map((name) => env[name] ?? "")
}
