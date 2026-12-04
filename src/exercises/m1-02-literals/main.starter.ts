// Relay's log level. LOG_LEVEL arrives as any string. The rest of Relay must only ever see
// one of four levels. Fix the type errors, then make the tests pass.
//
// Rules:
// - LOG_LEVEL is optional. When it is not set, the level is "info".
// - It is case-insensitive: "WARN" means "warn".
// - Anything else throws: LOG_LEVEL must be one of debug, info, warn, error, got <raw>

export const LEVELS = ["debug", "info", "warn", "error"]
export type LogLevel = (typeof LEVELS)[number]

const RANK = { debug: 10, info: 20, warn: 30, error: 40 }

export function shouldLog(min: LogLevel, at: LogLevel): boolean {
  return RANK[at] >= RANK[min]
}

export function parseLevel(raw: string | undefined): LogLevel {
  return raw ?? "info"
}
