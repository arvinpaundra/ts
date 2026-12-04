import { expect, test } from "bun:test"
import { handler, listens, registrationOf, retry, timed, type Sink } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

function flaky(failures: number) {
  const state = { calls: 0 }
  return {
    state,
    run(): Promise<string> {
      state.calls++
      return state.calls <= failures ? Promise.reject(new Error(`attempt ${state.calls}`)) : Promise.resolve("done")
    }
  }
}

test("retry calls the method again until it succeeds", async () => {
  const probe = flaky(2)
  class Delivery {
    @retry({ attempts: 3 })
    async send(to: string): Promise<string> {
      return `${await probe.run()}:${to}`
    }
  }
  expect(await new Delivery().send("ops")).toBe("done:ops")
  expect(probe.state.calls).toBe(3)
})

test("retry rethrows the last error after the final attempt", async () => {
  const probe = flaky(10)
  class Delivery {
    @retry({ attempts: 3 })
    async send(): Promise<string> {
      return probe.run()
    }
  }
  const outcome = await new Delivery().send().then(
    () => "resolved",
    (error: unknown) => (error instanceof Error ? error.message : "not an error")
  )
  expect(outcome).toBe("attempt 3")
  expect(probe.state.calls).toBe(3)
})

test("retry keeps `this` and rejects attempts below one", async () => {
  class Counter {
    count = 0
    @retry({ attempts: 2 })
    async bump(): Promise<number> {
      this.count++
      if (this.count < 2) throw new Error("again")
      return this.count
    }
  }
  const counter = new Counter()
  expect(await counter.bump()).toBe(2)
  expect(() => retry({ attempts: 0 })).toThrow("attempts")
})

test("timed reports the method name and elapsed time, also when the method throws", async () => {
  const entries: Array<{ name: string; ms: number }> = []
  const sink: Sink = (entry) => entries.push({ ...entry })
  let tick = 0
  const now = () => (tick += 5)
  class Worker {
    @timed(sink, now)
    async ok(): Promise<number> {
      return 1
    }
    @timed(sink, now)
    async broken(): Promise<number> {
      throw new Error("boom")
    }
  }
  const worker = new Worker()
  expect(await worker.ok()).toBe(1)
  const failure = await worker.broken().then(
    () => "resolved",
    (error: unknown) => (error instanceof Error ? error.message : "not an error")
  )
  expect(failure).toBe("boom")
  expect(entries).toEqual([
    { name: "ok", ms: 5 },
    { name: "broken", ms: 5 }
  ])
})

test("listens collects routes per class and subclasses do not leak into their parent", () => {
  @handler("github")
  class Github {
    @listens("push") onPush = (event: { ref: string }) => event.ref
    @listens("ping") onPing = (event: { zen: string }) => event.zen
  }
  @handler("github-enterprise")
  class Enterprise extends Github {
    @listens("release") onRelease = (event: { tag: string }) => event.tag
  }
  @handler("other")
  class Other {}
  expect(registrationOf(Github)).toEqual({ source: "github", routes: { push: "onPush", ping: "onPing" } })
  expect(registrationOf(Enterprise)).toEqual({
    source: "github-enterprise",
    routes: { push: "onPush", ping: "onPing", release: "onRelease" }
  })
  expect(registrationOf(Other)).toEqual({ source: "other", routes: {} })
  expect(registrationOf(class {})).toBe(undefined)
})

export function typeChecks() {
  class Types {
    // @ts-expect-error: retry needs a method that returns a Promise
    @retry({ attempts: 2 }) sync(): number {
      return 1
    }
    // @ts-expect-error: timed needs a method that returns a Promise
    @timed(() => {}, () => 0) syncTimed(): number {
      return 1
    }
    @listens("push") ok = (event: { ref: string }) => event.ref
    // @ts-expect-error: a number is not a handler function
    @listens("push") notAFunction = 1
    // @ts-expect-error: the push payload has no `zen`
    @listens("push") wrongPayload = (event: { zen: string }) => event.zen
    // @ts-expect-error: listens decorates fields, not methods
    @listens("ping") method(event: { zen: string }) {
      return event.zen
    }
    // @ts-expect-error: private fields are not reachable from outside the class
    @listens("ping") #hidden = (event: { zen: string }) => event.zen
  }
  return Types
}

class Probe {
  @retry({ attempts: 2 }) async fetch(id: string): Promise<number> {
    return id.length
  }
}
export type RetryKeepsTheSignature = Expect<Equal<Probe["fetch"], (id: string) => Promise<number>>>
