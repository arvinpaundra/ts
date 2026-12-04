export interface Settings {
  readonly port: number
  readonly queueUrl: string
  readonly timeoutMs: number
  readonly tls?: { readonly cert: string; readonly key: string }
}

export type Overrides = Partial<Settings>

export const DEFAULTS: Settings = { port: 8080, queueUrl: "localhost:6379", timeoutMs: 5000 }

export function fromEnv(env: Record<string, string | undefined>): Overrides {
  const { PORT, QUEUE_URL, TIMEOUT_MS, TLS_CERT, TLS_KEY } = env
  if ((TLS_CERT === undefined) !== (TLS_KEY === undefined)) throw new Error("TLS_CERT and TLS_KEY must be set together")
  return {
    ...(PORT === undefined ? {} : { port: Number(PORT) }),
    ...(QUEUE_URL === undefined ? {} : { queueUrl: QUEUE_URL }),
    ...(TIMEOUT_MS === undefined ? {} : { timeoutMs: Number(TIMEOUT_MS) }),
    ...(TLS_CERT === undefined || TLS_KEY === undefined ? {} : { tls: { cert: TLS_CERT, key: TLS_KEY } })
  }
}

export function resolve(defaults: Settings, overrides: Overrides): Settings {
  return { ...defaults, ...overrides }
}
