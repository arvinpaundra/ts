import { expect, test } from "bun:test"
import { readEnv, requireEnv, type Env } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

const env: Env = { PORT: "3000", HOST: "0.0.0.0", BAD: "abc" }
const host = readEnv(env, "HOST")
const queue = readEnv(env, "QUEUE_URL", "localhost:6379")
const port = readEnv(env, "PORT", 8080)
export type ReturnTypes = [
  Expect<Equal<typeof host, string | undefined>>,
  Expect<Equal<typeof queue, string>>,
  Expect<Equal<typeof port, number>>
]

test("a set variable", () => expect(host).toBe("0.0.0.0"))
test("a string fallback", () => expect(queue).toBe("localhost:6379"))
test("a number is parsed", () => expect(port).toBe(3000))
test("a number fallback", () => expect(readEnv(env, "TIMEOUT_MS", 5000)).toBe(5000))
test("a value that is not a number is rejected", () => expect(() => readEnv(env, "BAD", 1)).toThrow("BAD must be a number, got abc"))
test("required variables in order", () => expect(requireEnv(env, "HOST", "PORT")).toEqual(["0.0.0.0", "3000"]))
test("every missing variable is named", () =>
  expect(() => requireEnv(env, "HOST", "QUEUE_URL", "TOKEN")).toThrow("missing environment variables: QUEUE_URL, TOKEN"))
