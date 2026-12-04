export interface Config {
  port: number
  queueUrl: string
  timeoutMs?: number
}

const toInteger = (name: string, raw: string): number => {
  const n = Number(raw)
  if (!Number.isInteger(n)) throw new Error(`${name} must be an integer, got ${raw}`)
  return n
}

export function loadConfig(env: Record<string, string | undefined>, argv: string[]): Config {
  const queueUrl = env.QUEUE_URL
  if (queueUrl === undefined) throw new Error("QUEUE_URL is required")
  const rawPort = env.PORT ?? argv[0]
  const config: Config = {
    port: rawPort === undefined ? 8080 : toInteger("PORT", rawPort),
    queueUrl
  }
  if (env.TIMEOUT_MS !== undefined) config.timeoutMs = toInteger("TIMEOUT_MS", env.TIMEOUT_MS)
  return config
}
