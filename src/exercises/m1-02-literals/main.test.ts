import { expect, test } from "bun:test"
import { LEVELS, parseLevel, shouldLog, type LogLevel } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type LogLevelIsALiteralUnion = Expect<Equal<LogLevel, "debug" | "info" | "warn" | "error">>

test("four levels", () => expect(LEVELS.length).toBe(4))
test("info when LOG_LEVEL is not set", () => expect(parseLevel(undefined)).toBe("info"))
test("case-insensitive", () => expect(parseLevel("WARN")).toBe("warn"))
test("an unknown level is rejected", () =>
  expect(() => parseLevel("verbose")).toThrow("LOG_LEVEL must be one of debug, info, warn, error, got verbose"))
test("error is printed at the warn threshold", () => expect(shouldLog("warn", "error")).toBe(true))
test("info is not printed at the warn threshold", () => expect(shouldLog("warn", "info")).toBe(false))
