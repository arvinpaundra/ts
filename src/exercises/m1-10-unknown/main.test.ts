import { expect, test } from "bun:test"
import { parseConfigFile, validate } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type TakesUnknown = Expect<Equal<Parameters<typeof validate>[0], unknown>>

test("a full file", () =>
  expect(parseConfigFile(`{ "port": 3000, "queueUrl": "redis:6379", "tags": ["eu", "prod"] }`)).toEqual({
    port: 3000,
    queueUrl: "redis:6379",
    tags: ["eu", "prod"]
  }))
test("tags default to []", () => expect(parseConfigFile(`{}`).tags).toEqual([]))
test("absent keys stay absent", () => expect("port" in parseConfigFile(`{}`)).toBe(false))
test("not an object", () => expect(() => parseConfigFile(`[1, 2]`)).toThrow("relay.json must be an object"))
test("null", () => expect(() => parseConfigFile(`null`)).toThrow("relay.json must be an object"))
test("a typo", () => expect(() => parseConfigFile(`{ "prot": 3000 }`)).toThrow("unknown key: prot"))
test("port as a string", () => expect(() => parseConfigFile(`{ "port": "3000" }`)).toThrow("port must be a number"))
test("queueUrl as a number", () => expect(() => parseConfigFile(`{ "queueUrl": 6379 }`)).toThrow("queueUrl must be a string"))
test("tags with a number", () => expect(() => parseConfigFile(`{ "tags": ["eu", 1] }`)).toThrow("tags must be an array of strings"))
test("not JSON", () => expect(() => parseConfigFile(`{ port: 3000 }`)).toThrow("relay.json is not valid JSON"))
