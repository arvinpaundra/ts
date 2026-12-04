export type LogLevel = "debug" | "info" | "warn" | "error"

export function banner(): string {
  return `relay ${__RELAY_VERSION__} (built ${__BUILD_TIME__})`
}

export function readLevel(): LogLevel {
  return process.env.RELAY_LOG ?? "info"
}

export function readPort(): number {
  return Number(process.env.RELAY_PORT ?? "8080")
}
