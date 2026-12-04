import { expect, test } from "bun:test"
import { ConfigError, loadConfig } from "./main.ts"

const thrown = (f: () => unknown): unknown => {
  try {
    f()
  } catch (error) {
    return error
  }
  return undefined
}

test("defaults", () => expect(loadConfig({}, [])).toEqual({ port: 8080, queue: ["localhost", 6379], logLevel: "info" }))
test("timeoutMs is absent by default", () => expect("timeoutMs" in loadConfig({}, [])).toBe(false))
test("PORT", () => expect(loadConfig({ PORT: "3000" }, []).port).toBe(3000))
test("--port wins over PORT", () => expect(loadConfig({ PORT: "3000" }, ["--port", "9000"]).port).toBe(9000))
test("QUEUE_URL", () => expect(loadConfig({ QUEUE_URL: "redis:6380" }, []).queue).toEqual(["redis", 6380]))
test("--queue wins over QUEUE_URL", () =>
  expect(loadConfig({ QUEUE_URL: "redis:6380" }, ["--queue", "q:1"]).queue).toEqual(["q", 1]))
test("LOG_LEVEL is case-insensitive", () => expect(loadConfig({ LOG_LEVEL: "WARN" }, []).logLevel).toBe("warn"))
test("TIMEOUT_MS", () => expect(loadConfig({ TIMEOUT_MS: "250" }, []).timeoutMs).toBe(250))
test("an unknown flag", () => expect(() => loadConfig({}, ["--prot", "1"])).toThrow("unknown flag: --prot"))
test("a flag without a value", () => expect(() => loadConfig({}, ["--port"])).toThrow("--port needs a value"))
test("a port that is not an integer", () => expect(() => loadConfig({ PORT: "abc" }, [])).toThrow("port must be an integer, got abc"))
test("a port out of range", () => expect(() => loadConfig({ PORT: "70000" }, [])).toThrow("port must be between 1 and 65535, got 70000"))
test("a bad queue", () => expect(() => loadConfig({ QUEUE_URL: "redis" }, [])).toThrow("queue must be host:port, got redis"))
test("a bad level", () =>
  expect(() => loadConfig({ LOG_LEVEL: "verbose" }, [])).toThrow("LOG_LEVEL must be one of debug, info, warn, error, got verbose"))
test("a bad timeout", () => expect(() => loadConfig({ TIMEOUT_MS: "soon" }, [])).toThrow("TIMEOUT_MS must be an integer, got soon"))
test("every problem is reported at once", () => {
  const error = thrown(() => loadConfig({ PORT: "abc", LOG_LEVEL: "verbose" }, []))
  expect(error instanceof ConfigError && error.problems.length).toBe(2)
})
test("a ConfigError exits with 78", () => {
  const error = thrown(() => loadConfig({ PORT: "abc" }, []))
  expect(error instanceof ConfigError && error.exitCode).toBe(78)
})
