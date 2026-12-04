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

const FLAGS = ["--port", "--queue"] as const
type Flag = (typeof FLAGS)[number]

export function loadConfig(env: Env, argv: readonly string[]): Config {
  const problems: string[] = []

  const integer = (name: string, raw: string): number | undefined => {
    const n = Number(raw)
    if (raw.trim() === "" || !Number.isInteger(n)) {
      problems.push(`${name} must be an integer, got ${raw}`)
      return undefined
    }
    return n
  }

  const flags: Partial<Record<Flag, string>> = {}
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i] ?? ""
    const value = argv[i + 1]
    const flag = FLAGS.find((f) => f === name)
    if (flag === undefined) problems.push(`unknown flag: ${name}`)
    else if (value === undefined) problems.push(`${flag} needs a value`)
    else flags[flag] = value
  }

  let port = 8080
  const rawPort = flags["--port"] ?? env.PORT
  if (rawPort !== undefined) {
    const n = integer("port", rawPort)
    if (n !== undefined && (n < 1 || n > 65535)) problems.push(`port must be between 1 and 65535, got ${n}`)
    else if (n !== undefined) port = n
  }

  const rawQueue = flags["--queue"] ?? env.QUEUE_URL ?? "localhost:6379"
  const parts = rawQueue.split(":")
  const [host, queuePort] = parts
  let queue: HostPort | undefined
  if (parts.length !== 2 || host === undefined || host === "" || queuePort === undefined || !/^\d+$/.test(queuePort)) {
    problems.push(`queue must be host:port, got ${rawQueue}`)
  } else {
    queue = [host, Number(queuePort)]
  }

  const rawLevel = env.LOG_LEVEL ?? "info"
  const logLevel = LEVELS.find((l) => l === rawLevel.toLowerCase())
  if (logLevel === undefined) problems.push(`LOG_LEVEL must be one of ${LEVELS.join(", ")}, got ${rawLevel}`)

  const timeoutMs = env.TIMEOUT_MS === undefined ? undefined : integer("TIMEOUT_MS", env.TIMEOUT_MS)

  if (problems.length > 0 || queue === undefined || logLevel === undefined) throw new ConfigError(problems)
  return { port, queue, logLevel, ...(timeoutMs === undefined ? {} : { timeoutMs }) }
}
