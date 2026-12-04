import { expect, test } from "bun:test"
import { DEFAULTS, fromEnv, resolve } from "./main.ts"

test("an empty environment sets nothing", () => expect(Object.keys(fromEnv({})).length).toBe(0))
test("defaults survive an empty environment", () => expect(resolve(DEFAULTS, fromEnv({})).port).toBe(8080))
test("QUEUE_URL overrides the default", () =>
  expect(resolve(DEFAULTS, fromEnv({ QUEUE_URL: "redis:6379" })).queueUrl).toBe("redis:6379"))
test("TIMEOUT_MS is read as a number", () => expect(resolve(DEFAULTS, fromEnv({ TIMEOUT_MS: "250" })).timeoutMs).toBe(250))
test("no tls key without TLS_CERT and TLS_KEY", () => expect("tls" in resolve(DEFAULTS, fromEnv({}))).toBe(false))
test("TLS_CERT and TLS_KEY together", () =>
  expect(fromEnv({ TLS_CERT: "c.pem", TLS_KEY: "k.pem" }).tls).toEqual({ cert: "c.pem", key: "k.pem" }))
test("TLS_CERT alone is rejected", () =>
  expect(() => fromEnv({ TLS_CERT: "c.pem" })).toThrow("TLS_CERT and TLS_KEY must be set together"))
