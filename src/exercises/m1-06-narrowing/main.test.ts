import { expect, test } from "bun:test"
import { normalize } from "./main.ts"

test("port defaults to 8080", () => expect(normalize({}).port).toBe(8080))
test("a numeric port is used as is", () => expect(normalize({ port: 3000 }).port).toBe(3000))
test("a string port is trimmed and parsed", () => expect(normalize({ port: " 3000 " }).port).toBe(3000))
test("a string port must be an integer", () => expect(() => normalize({ port: "abc" })).toThrow("port must be an integer, got abc"))
test("retries: 0 means never retry", () => expect(normalize({ retries: 0 }).retries).toBe(0))
test("retries: null means the default", () => expect(normalize({ retries: null }).retries).toBe(3))
test("tls: true is self-signed", () => expect(normalize({ tls: true }).tls).toBe("self-signed"))
test("tls: false is off", () => expect(normalize({ tls: false }).tls).toBe("off"))
test("tls: files are kept", () => expect(normalize({ tls: { cert: "c.pem", key: "k.pem" } }).tls).toEqual({ cert: "c.pem", key: "k.pem" }))
test("auth: a token", () => expect(normalize({ auth: { token: "t0k" } }).authHeader).toBe("Bearer t0k"))
test("auth: user and password", () =>
  expect(normalize({ auth: { user: "relay", password: "s3cret" } }).authHeader).toBe(`Basic ${btoa("relay:s3cret")}`))
test("auth: none", () => expect(normalize({}).authHeader).toBe(null))
