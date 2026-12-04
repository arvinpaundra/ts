import { expect, test } from "bun:test"
import { exitCodeForSignal, forwardSignals, realTimers, stopWithGrace } from "./main.ts"
import type { Signal, SignalSource, Stoppable, Timers } from "./main.ts"

function fakeChild(exitCode: number | null = null) {
  const signals: string[] = []
  let finish: (code: number) => void = () => {}
  const exited = new Promise<number>((resolve) => {
    finish = resolve
  })
  const child: Stoppable & { signals: string[]; exit(code: number): void } = {
    get exitCode() {
      return exitCode
    },
    exited,
    kill(signal) {
      signals.push(signal)
    },
    signals,
    exit(code) {
      exitCode = code
      finish(code)
    },
  }
  return child
}

function fakeTimers() {
  const scheduled = new Map<number, { fn: () => void; ms: number }>()
  const cleared: number[] = []
  let next = 1
  const timers: Timers & { scheduled: typeof scheduled; cleared: number[]; fireAll(): void } = {
    setTimeout(fn, ms) {
      const id = next++
      scheduled.set(id, { fn, ms })
      return id
    },
    clearTimeout(id) {
      cleared.push(id)
      scheduled.delete(id)
    },
    scheduled,
    cleared,
    fireAll() {
      for (const [id, timer] of [...scheduled]) {
        scheduled.delete(id)
        timer.fn()
      }
    },
  }
  return timers
}

test("exit codes for signals are 128 + the signal number", () => {
  expect(exitCodeForSignal("SIGHUP")).toBe(129)
  expect(exitCodeForSignal("SIGINT")).toBe(130)
  expect(exitCodeForSignal("SIGQUIT")).toBe(131)
  expect(exitCodeForSignal("SIGKILL")).toBe(137)
  expect(exitCodeForSignal("SIGTERM")).toBe(143)
})

test("an already exited child gets no signal and no timer", async () => {
  const child = fakeChild(0)
  const timers = fakeTimers()
  expect(await stopWithGrace(child, 1000, timers)).toEqual({ _tag: "AlreadyExited", code: 0 })
  expect(child.signals).toEqual([])
  expect(timers.scheduled.size + timers.cleared.length).toBe(0)
})

test("SIGTERM first, with exactly one timer of graceMs", async () => {
  const child = fakeChild()
  const timers = fakeTimers()
  const outcome = stopWithGrace(child, 2500, timers)
  expect(child.signals).toEqual(["SIGTERM"])
  expect([...timers.scheduled.values()].map((t) => t.ms)).toEqual([2500])
  child.exit(0)
  await outcome
})

test("a child that exits within the grace period is Graceful and the timer is cleared", async () => {
  const child = fakeChild()
  const timers = fakeTimers()
  const outcome = stopWithGrace(child, 1000, timers)
  child.exit(0)
  expect(await outcome).toEqual({ _tag: "Graceful", code: 0 })
  expect(timers.scheduled.size).toBe(0)
  expect(timers.cleared.length).toBe(1)
  timers.fireAll()
  expect(child.signals).toEqual(["SIGTERM"])
})

test("a child that ignores SIGTERM gets SIGKILL when the timer fires", async () => {
  const child = fakeChild()
  const timers = fakeTimers()
  const outcome = stopWithGrace(child, 1000, timers)
  expect(child.signals).toEqual(["SIGTERM"])
  timers.fireAll()
  expect(child.signals).toEqual(["SIGTERM", "SIGKILL"])
  child.exit(137)
  expect(await outcome).toEqual({ _tag: "Killed", code: 137 })
})

test("a Graceful exit reports the child's own non-zero code", async () => {
  const child = fakeChild()
  const outcome = stopWithGrace(child, 1000, fakeTimers())
  child.exit(143)
  expect(await outcome).toEqual({ _tag: "Graceful", code: 143 })
})

test("forwardSignals forwards listed signals and removes its listeners", () => {
  const listeners = new Map<Signal, Set<() => void>>()
  const source: SignalSource = {
    on: (signal, fn) => void (listeners.get(signal) ?? listeners.set(signal, new Set()).get(signal))?.add(fn),
    off: (signal, fn) => void listeners.get(signal)?.delete(fn),
  }
  const received: Signal[] = []
  const stop = forwardSignals(source, { kill: (s) => void received.push(s) }, ["SIGINT", "SIGTERM"])

  for (const fn of listeners.get("SIGINT") ?? []) fn()
  for (const fn of listeners.get("SIGTERM") ?? []) fn()
  expect(received).toEqual(["SIGINT", "SIGTERM"])
  expect(listeners.get("SIGHUP")).toBe(undefined)

  stop()
  expect(listeners.get("SIGINT")?.size).toBe(0)
  expect(listeners.get("SIGTERM")?.size).toBe(0)
})

async function spawnReady(script: string) {
  const child = Bun.spawn([process.execPath, "-e", script], { stdout: "pipe", stderr: "ignore" })
  const reader = child.stdout.getReader()
  await reader.read()
  reader.releaseLock()
  return child
}

test("real child that ignores SIGTERM is killed after the grace period", async () => {
  const child = await spawnReady("process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000)")
  const started = performance.now()
  const outcome = await stopWithGrace(child, 200, realTimers())
  expect(outcome).toEqual({ _tag: "Killed", code: 137 })
  expect(child.signalCode).toBe("SIGKILL")
  expect(performance.now() - started >= 150).toBe(true)
})

test("real child that handles SIGTERM exits on its own, no SIGKILL", async () => {
  const child = await spawnReady("process.on('SIGTERM', () => process.exit(7)); console.log('ready'); setInterval(() => {}, 1000)")
  const outcome = await stopWithGrace(child, 5000, realTimers())
  expect(outcome).toEqual({ _tag: "Graceful", code: 7 })
})
