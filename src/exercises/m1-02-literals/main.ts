export const LEVELS = ["debug", "info", "warn", "error"] as const
export type LogLevel = (typeof LEVELS)[number]

const RANK = { debug: 10, info: 20, warn: 30, error: 40 } as const satisfies Record<LogLevel, number>

export function shouldLog(min: LogLevel, at: LogLevel): boolean {
  return RANK[at] >= RANK[min]
}

export function parseLevel(raw: string | undefined): LogLevel {
  if (raw === undefined) return "info"
  const level = LEVELS.find((l) => l === raw.toLowerCase())
  if (level === undefined) throw new Error(`LOG_LEVEL must be one of ${LEVELS.join(", ")}, got ${raw}`)
  return level
}
