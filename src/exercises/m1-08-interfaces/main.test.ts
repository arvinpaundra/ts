import { expect, test } from "bun:test"
import { MemorySink, type BufferedSink } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type Members = Expect<Equal<keyof BufferedSink, "name" | "write" | "flush" | "capacity">>
export type NameIsAString = Expect<Equal<BufferedSink["name"], string>>

const sink: BufferedSink = new MemorySink(2)

test("named memory", () => expect(sink.name).toBe("memory"))
test("flush returns what was written", () => {
  const s = new MemorySink(10)
  s.write("boot")
  s.write("ready")
  expect(s.flush()).toEqual(["boot", "ready"])
})
test("flush empties the sink", () => {
  const s = new MemorySink(10)
  s.write("boot")
  s.flush()
  expect(s.flush()).toEqual([])
})
test("the oldest line is dropped when full", () => {
  const s = new MemorySink(2)
  s.write("a")
  s.write("b")
  s.write("c")
  expect(s.flush()).toEqual(["b", "c"])
})
