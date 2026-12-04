import { expect, test } from "bun:test"
import { loadConfig } from "./main.ts"

const QUEUE_URL = "redis://localhost:6379"

test("PORT wins over the CLI argument", () => expect(loadConfig({ QUEUE_URL, PORT: "3000" }, ["9000"]).port).toBe(3000))
test("the first CLI argument is the fallback", () => expect(loadConfig({ QUEUE_URL }, ["9000"]).port).toBe(9000))
test("8080 when neither is given", () => expect(loadConfig({ QUEUE_URL }, []).port).toBe(8080))
test("a port that is not an integer is rejected", () =>
  expect(() => loadConfig({ QUEUE_URL, PORT: "abc" }, [])).toThrow("PORT must be an integer, got abc"))
test("QUEUE_URL is required", () => expect(() => loadConfig({}, [])).toThrow("QUEUE_URL is required"))
test("timeoutMs is left out when TIMEOUT_MS is not set", () =>
  expect("timeoutMs" in loadConfig({ QUEUE_URL }, [])).toBe(false))
test("TIMEOUT_MS is read as a number", () => expect(loadConfig({ QUEUE_URL, TIMEOUT_MS: "500" }, []).timeoutMs).toBe(500))
