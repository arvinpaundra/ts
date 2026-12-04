import { expect, test } from "bun:test"
import { TypedEmitter } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

interface RelayEvents {
  "job.started": { jobId: string; worker: string }
  "job.failed": { jobId: string; reason: string }
  "queue.drained": undefined
}

test("on delivers the payload and emit counts listeners", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const seen: string[] = []
  bus.on("job.started", (p) => {
    seen.push(`${p.jobId}@${p.worker}`)
  })
  bus.on("job.started", (p) => {
    seen.push(p.jobId)
  })
  expect(bus.emit("job.started", { jobId: "j1", worker: "w1" })).toBe(2)
  expect(seen).toEqual(["j1@w1", "j1"])
})

test("payload types are inferred from the event name", () => {
  const bus = new TypedEmitter<RelayEvents>()
  bus.on("job.started", (p) => {
    type P = Expect<Equal<typeof p, { jobId: string; worker: string }>>
    const check: P = true
    expect(check).toBe(true)
  })
  bus.on("queue.drained", (p) => {
    type P = Expect<Equal<typeof p, undefined>>
    const check: P = true
    expect(check).toBe(true)
  })
  bus.emit("job.started", { jobId: "j", worker: "w" })
  bus.emit("queue.drained", undefined)
})

test("the unsubscribe function removes only that registration", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const calls: string[] = []
  const listener = () => {
    calls.push("x")
  }
  const off1 = bus.on("queue.drained", listener)
  bus.on("queue.drained", listener)
  expect(bus.listenerCount("queue.drained")).toBe(2)
  off1()
  expect(bus.listenerCount("queue.drained")).toBe(1)
  expect(bus.emit("queue.drained", undefined)).toBe(1)
  expect(calls).toEqual(["x"])
})

test("once runs a single time", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const reasons: string[] = []
  bus.once("job.failed", (p) => {
    reasons.push(p.reason)
  })
  expect(bus.emit("job.failed", { jobId: "j1", reason: "boom" })).toBe(1)
  expect(bus.emit("job.failed", { jobId: "j2", reason: "bang" })).toBe(0)
  expect(reasons).toEqual(["boom"])
  expect(bus.listenerCount("job.failed")).toBe(0)
})

test("once can be cancelled before it fires", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const off = bus.once("queue.drained", () => {
    throw new Error("must not run")
  })
  off()
  expect(bus.emit("queue.drained", undefined)).toBe(0)
})

test("emit with no listeners returns 0", () => {
  expect(new TypedEmitter<RelayEvents>().emit("queue.drained", undefined)).toBe(0)
})

test("a throwing listener does not stop the others; the first error is rethrown", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const ran: string[] = []
  bus.on("job.failed", () => {
    ran.push("a")
    throw new Error("first")
  })
  bus.on("job.failed", () => {
    ran.push("b")
    throw new Error("second")
  })
  bus.on("job.failed", () => {
    ran.push("c")
  })
  expect(() => bus.emit("job.failed", { jobId: "j", reason: "r" })).toThrow("first")
  expect(ran).toEqual(["a", "b", "c"])
})

test("a listener may unsubscribe itself while emit is running", () => {
  const bus = new TypedEmitter<RelayEvents>()
  const ran: string[] = []
  const off = bus.on("queue.drained", () => {
    ran.push("a")
    off()
  })
  bus.on("queue.drained", () => {
    ran.push("b")
  })
  expect(bus.emit("queue.drained", undefined)).toBe(2)
  expect(ran).toEqual(["a", "b"])
  expect(bus.listenerCount("queue.drained")).toBe(1)
})

test("listeners are truly private", () => {
  const bus = new TypedEmitter<RelayEvents>()
  bus.on("queue.drained", () => {})
  expect(Object.keys(bus).length).toBe(0)
})

test("emit and on reject wrong names and payloads", () => {
  const bus = new TypedEmitter<RelayEvents>()
  // @ts-expect-error: payload is missing reason
  bus.emit("job.failed", { jobId: "j" })
  // @ts-expect-error: unknown event name
  bus.emit("job.exploded", { jobId: "j" })
  // @ts-expect-error: unknown event name
  bus.on("job.exploded", () => {})
  // @ts-expect-error: the listener reads a property the payload does not have
  bus.on("job.started", (p) => p.reason)
  // @ts-expect-error: queue.drained takes undefined, not an object
  bus.emit("queue.drained", { jobId: "j" })
  // @ts-expect-error: listenerCount takes an event name
  bus.listenerCount("nope")
  expect(true).toBe(true)
})
