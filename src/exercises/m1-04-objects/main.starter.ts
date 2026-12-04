// Relay's settings come in layers: built-in defaults, then whatever the environment sets.
// tsc reports errors in fromEnv. Fix them, then make the tests pass.
//
// Rules:
// - fromEnv returns only the settings the environment actually sets. No key may be present
//   with the value undefined.
// - TLS_CERT and TLS_KEY are set together or not at all. One alone throws:
//   TLS_CERT and TLS_KEY must be set together

export interface Settings {
  readonly port: number
  readonly queueUrl: string
  readonly timeoutMs: number
  readonly tls?: { readonly cert: string; readonly key: string }
}

export type Overrides = Partial<Settings>

export const DEFAULTS: Settings = { port: 8080, queueUrl: "localhost:6379", timeoutMs: 5000 }

export function fromEnv(env: Record<string, string | undefined>): Overrides {
  return {
    port: env.PORT === undefined ? undefined : Number(env.PORT),
    queueURL: env.QUEUE_URL,
    timeoutMs: env.TIMEOUT_MS === undefined ? undefined : Number(env.TIMEOUT_MS)
  }
}

export function resolve(defaults: Settings, overrides: Overrides): Settings {
  return { ...defaults, ...overrides }
}
