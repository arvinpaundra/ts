// Capstone: Relay's whole config loader, using everything from M1. It type-checks, but it
// ignores almost every rule. Press Run: each failing test is one rule left to implement.
//
//   relay [--port N] [--queue host:port]
//   env: PORT, QUEUE_URL (host:port), LOG_LEVEL, TIMEOUT_MS
//
// Rules:
// - A flag wins over its env variable, which wins over the default.
//   Defaults: port 8080, queue localhost:6379, log level info.
// - Only --port and --queue exist: unknown flag: <flag>. A flag needs a value: <flag> needs a value
// - port must be an integer (port must be an integer, got <raw>) between 1 and 65535
//   (port must be between 1 and 65535, got <n>).
// - The queue must be host:port: queue must be host:port, got <raw>
// - LOG_LEVEL is case-insensitive and one of four:
//   LOG_LEVEL must be one of debug, info, warn, error, got <raw>
// - TIMEOUT_MS must be an integer (TIMEOUT_MS must be an integer, got <raw>). When it is not set,
//   timeoutMs is absent.
// - Every problem is collected. Then one ConfigError is thrown, listing them one per line.
//   A ConfigError has exitCode 78 (EX_CONFIG), so a supervisor won't restart a broken config.

export type Env = Record<string, string | undefined>

export const LEVELS = ["debug", "info", "warn", "error"] as const
export type LogLevel = (typeof LEVELS)[number]

export type HostPort = readonly [host: string, port: number]

export interface Config {
  readonly port: number
  readonly queue: HostPort
  readonly logLevel: LogLevel
  readonly timeoutMs?: number
}

export class ConfigError extends Error {
  readonly exitCode = 78
  readonly problems: readonly string[]

  constructor(problems: readonly string[]) {
    super(problems.join("\n"))
    this.name = "ConfigError"
    this.problems = problems
  }
}

export function loadConfig(env: Env, argv: readonly string[]): Config {
  return {
    port: Number(env.PORT ?? 8080),
    queue: ["localhost", 6379],
    logLevel: "info"
  }
}
