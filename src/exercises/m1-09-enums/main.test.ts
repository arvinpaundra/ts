import { expect, test } from "bun:test"
import { ExitCode, exitCodeFor, nameOf } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type PlainUnion = Expect<Equal<ExitCode, 0 | 64 | 69 | 78>>

test("four codes, no reverse mapping", () => expect(Object.keys(ExitCode).length).toBe(4))
test("no failure exits 0", () => expect(exitCodeFor(null)).toBe(0))
test("a bad flag is a usage error", () => expect(exitCodeFor("bad-flag")).toBe(64))
test("a dead queue is unavailable", () => expect(exitCodeFor("queue-down")).toBe(69))
test("a bad config is a config error", () => expect(exitCodeFor("bad-config")).toBe(78))
test("names", () => expect(nameOf(ExitCode.Config)).toBe("Config"))
