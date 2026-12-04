import { expect, test } from "bun:test"
import { parseFlags, parseHostPort, type HostPort } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type HostPortIsReadonly = Expect<Equal<HostPort, readonly [string, number]>>
export type FlagsAreReadonly = Expect<Equal<ReturnType<typeof parseFlags>, readonly (readonly [string, string])[]>>

test("host and port", () => expect(parseHostPort("localhost:6379")).toEqual(["localhost", 6379]))
test("a missing port is rejected", () => expect(() => parseHostPort("localhost")).toThrow("expected host:port, got localhost"))
test("a port that is not digits is rejected", () => expect(() => parseHostPort("localhost:abc")).toThrow("got localhost:abc"))
test("flags become pairs", () =>
  expect(parseFlags(["--port", "8080", "--queue", "localhost:6379"])).toEqual([["--port", "8080"], ["--queue", "localhost:6379"]]))
test("a flag without a value is rejected", () => expect(() => parseFlags(["--port"])).toThrow("--port needs a value"))
test("a value without a flag is rejected", () => expect(() => parseFlags(["8080"])).toThrow("expected a --flag, got 8080"))
test("argv is left as it was", () => {
  const argv = ["--port", "8080"]
  parseFlags(argv)
  expect(argv.length).toBe(2)
})
