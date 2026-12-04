import { readLevel } from "./main.ts"

// @ts-expect-error: a build-time constant is read-only
__RELAY_VERSION__ = "9.9.9"

// @ts-expect-error: __BUILD_TIME__ is an ISO string, not a number
export const built: number = __BUILD_TIME__

// @ts-expect-error: RELAY_LOG is a level name, not any string
export const level: "debug" = process.env.RELAY_LOG

// @ts-expect-error: readLevel() returns a LogLevel, never a number
export const bad: number = readLevel()
