import { expect, test } from "bun:test"
import { acquireLock, type Connection, lockAll, type Log, openConnection, runJob } from "./main.ts"

export function typeChecks(log: Log) {
  using ok: Connection = openConnection("a", log)
  // @ts-expect-error: a plain object with close() is not Disposable
  using notDisposable = { close() {} }
  return [ok, notDisposable]
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "not an error")

test("using closes a connection at the end of the block", () => {
  const log: Log = []
  {
    using c = openConnection("a", log)
    log.push(c.query("select 1"))
  }
  expect(log).toEqual(["open a", "a: select 1", "close a"])
})

test("using disposes in reverse order of declaration", () => {
  const log: Log = []
  {
    using _a = openConnection("a", log)
    using _b = openConnection("b", log)
  }
  expect(log).toEqual(["open a", "open b", "close b", "close a"])
})

test("runJob releases the lock, then the connection", async () => {
  const log: Log = []
  const result = await runJob(log, "j1", (c) => c.query("select 1"))
  expect(result).toBe("db: select 1")
  expect(log).toEqual(["open db", "lock j1", "run", "unlock j1", "close db"])
})

test("runJob cleans up and rethrows when work throws", async () => {
  const log: Log = []
  let caught: unknown
  try {
    await runJob(log, "j2", () => {
      throw new Error("boom")
    })
  } catch (e) {
    caught = e
  }
  expect(messageOf(caught)).toBe("boom")
  expect(log).toEqual(["open db", "lock j2", "run", "unlock j2", "close db"])
})

test("runJob reports a failing close when the job succeeded", async () => {
  const log: Log = []
  let caught: unknown
  try {
    await runJob(log, "j3", () => "x", { failOnClose: true })
  } catch (e) {
    caught = e
  }
  expect(messageOf(caught)).toBe("close failed: db")
  expect(log).toEqual(["open db", "lock j3", "run", "unlock j3", "close db"])
})

test("a failing close after a failing job gives a SuppressedError", async () => {
  const log: Log = []
  let caught: unknown
  try {
    await runJob(
      log,
      "j4",
      () => {
        throw new Error("job failed")
      },
      { failOnClose: true },
    )
  } catch (e) {
    caught = e
  }
  expect(caught instanceof SuppressedError).toBe(true)
  if (caught instanceof SuppressedError) {
    expect(messageOf(caught.error)).toBe("close failed: db")
    expect(messageOf(caught.suppressed)).toBe("job failed")
  }
})

test("lockAll returns a stack that unlocks in reverse order", async () => {
  const log: Log = []
  const stack = await lockAll(["a", "b", "c"], log)
  expect(log).toEqual(["lock a", "lock b", "lock c"])
  await stack.disposeAsync()
  expect(log).toEqual(["lock a", "lock b", "lock c", "unlock c", "unlock b", "unlock a"])
})

test("lockAll releases what it already took when one lock is busy", async () => {
  const log: Log = []
  let caught: unknown
  try {
    await lockAll(["a", "b", "c"], log, ["c"])
  } catch (e) {
    caught = e
  }
  expect(messageOf(caught)).toBe("lock busy: c")
  expect(log).toEqual(["lock a", "lock b", "unlock b", "unlock a"])
})

test("await using releases a lock after the block", async () => {
  const log: Log = []
  {
    await using lock = await acquireLock("k", log)
    log.push(`holding ${lock.key}`)
  }
  expect(log).toEqual(["lock k", "holding k", "unlock k"])
})
