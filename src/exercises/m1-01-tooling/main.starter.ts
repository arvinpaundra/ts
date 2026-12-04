// Relay's config loader. It runs under Bun today, but tsc reports errors, and one more bug is invisible to it.
// Make it type-check, then press Run: the tests describe what a correct loader does.
//
// Rules:
// - port comes from env.PORT, else the first CLI argument, else 8080. It must be an integer.
// - queueUrl comes from env.QUEUE_URL and is required.
// - timeoutMs comes from env.TIMEOUT_MS. When it is not set, leave the key out entirely.

export interface Config {
  port: number
  queueUrl: string
  timeoutMs?: number
}

export function loadConfig(env: Record<string, string | undefined>, argv: string[]): Config {
  const port = env.PORT ?? argv[0]
  return {
    port: Number(port),
    queueUrl: env.QUEUE_URL,
    timeoutMs: env.TIMEOUT_MS ? Number(env.TIMEOUT_MS) : undefined
  }
}

console.log(loadConfig({ QUEUE_URL: "redis://localhost:6379" }, ["9000"]))
