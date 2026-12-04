// Relay reads a lot of environment variables, so it gets two helpers.
// The hidden tests check the types each call returns: the starter returns
// string | number | undefined for every call. Use overloads and a rest parameter.
//
// Rules:
// - readEnv(env, name) returns the value or undefined.
// - readEnv(env, name, "fallback") returns a string, never undefined.
// - readEnv(env, name, 8080) returns a number. A value that is not a number throws:
//   <name> must be a number, got <raw>
// - requireEnv(env, "A", "B", ...) returns the values in order. If any are missing it throws once,
//   naming all of them: missing environment variables: A, B

export type Env = Record<string, string | undefined>

export function readEnv(env: Env, name: string, fallback?: string | number): string | number | undefined {
  const raw = env[name]
  if (raw === undefined) return fallback
  return typeof fallback === "number" ? Number(raw) : raw
}

export function requireEnv(env: Env, names: string[]): string[] {
  return names.map((name) => {
    const value = env[name]
    if (value === undefined) throw new Error(`missing environment variable: ${name}`)
    return value
  })
}
