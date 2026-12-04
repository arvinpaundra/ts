import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  checkSocketPath,
  decodeState,
  encodeState,
  flushLine,
  formatLogLine,
  frameLines,
  parseLogLine,
  parseState,
  transition,
} from "./main.ts"
import type { ContainerState } from "./main.ts"
import { askState, startMonitor } from "./monitor.ts"
import type { Monitor } from "./monitor.ts"

const created: ContainerState = { _tag: "Created" }
const running: ContainerState = { _tag: "Running", pid: 42, startedAt: 1000 }
const exited: ContainerState = { _tag: "Exited", code: 3, finishedAt: 2000 }

test("a container is created, started, then exited", () => {
  const started = transition(created, { _tag: "Started", pid: 42, at: 1000 })
  expect(started).toEqual({ ok: true, value: running })
  expect(transition(running, { _tag: "Exited", code: 3, at: 2000 })).toEqual({ ok: true, value: exited })
})

test("a failed spawn exits with 127 and never runs", () => {
  expect(transition(created, { _tag: "SpawnFailed", at: 5 })).toEqual({
    ok: true,
    value: { _tag: "Exited", code: 127, finishedAt: 5 },
  })
})

test("transitions that do not exist are errors, and Exited is final", () => {
  expect(transition(running, { _tag: "Started", pid: 1, at: 1 })).toEqual({
    ok: false,
    error: "cannot apply Started in state Running",
  })
  expect(transition(created, { _tag: "Exited", code: 0, at: 1 })).toEqual({
    ok: false,
    error: "cannot apply Exited in state Created",
  })
  expect(transition(exited, { _tag: "Exited", code: 0, at: 9 })).toEqual({
    ok: false,
    error: "cannot apply Exited in state Exited",
  })
  expect(transition(exited, { _tag: "Started", pid: 1, at: 9 })).toEqual({
    ok: false,
    error: "cannot apply Started in state Exited",
  })
  expect(transition(running, { _tag: "SpawnFailed", at: 9 })).toEqual({
    ok: false,
    error: "cannot apply SpawnFailed in state Running",
  })
})

test("frameLines keeps a partial line until its newline arrives", () => {
  const first = frameLines("", "hello\nwor")
  expect(first).toEqual({ lines: ["hello"], carry: "wor" })
  const second = frameLines(first.carry, "ld\nthree\n")
  expect(second).toEqual({ lines: ["world", "three"], carry: "" })
  expect(frameLines("", "no newline yet")).toEqual({ lines: [], carry: "no newline yet" })
})

test("frameLines handles empty lines, CRLF and chunks split anywhere", () => {
  expect(frameLines("", "a\n\nb\r\n")).toEqual({ lines: ["a", "", "b"], carry: "" })
  let carry = ""
  const lines: string[] = []
  for (const chunk of "one\ntwo\nthree".split("")) {
    const framed = frameLines(carry, chunk)
    carry = framed.carry
    lines.push(...framed.lines)
  }
  expect(lines).toEqual(["one", "two"])
  expect(flushLine(carry)).toEqual(["three"])
  expect(flushLine("")).toEqual([])
})

test("log lines round-trip through format and parse", () => {
  const text = formatLogLine(Date.UTC(2025, 0, 2, 3, 4, 5, 6), "stderr", "disk full: retrying")
  expect(text).toBe("2025-01-02T03:04:05.006Z stderr disk full: retrying")
  expect(parseLogLine(text)).toEqual({
    ok: true,
    value: { at: Date.UTC(2025, 0, 2, 3, 4, 5, 6), stream: "stderr", line: "disk full: retrying" },
  })
  expect(parseLogLine("2025-01-02T03:04:05.006Z stdout ")).toEqual({
    ok: true,
    value: { at: Date.UTC(2025, 0, 2, 3, 4, 5, 6), stream: "stdout", line: "" },
  })
})

test("parseLogLine rejects lines that are not ours", () => {
  for (const bad of ["", "stdout hello", "2025-01-02T03:04:05.006Z stdin hello", "yesterday stdout hello"]) {
    expect(parseLogLine(bad)).toEqual({ ok: false, error: `bad log line: ${bad}` })
  }
})

test("socket paths must be absolute and short enough for sockaddr_un", () => {
  expect(checkSocketPath("/tmp/m.sock")).toEqual({ ok: true, value: "/tmp/m.sock" })
  expect(checkSocketPath("m.sock")).toEqual({ ok: false, error: "socket path must be absolute" })
  const long = `/${"a".repeat(103)}`
  expect(checkSocketPath(long)).toEqual({ ok: false, error: `socket path too long (104 bytes, max 103): ${long}` })
  expect(checkSocketPath(`/${"a".repeat(102)}`).ok).toBe(true)
  const accents = `/${"é".repeat(52)}`
  expect(checkSocketPath(accents)).toEqual({ ok: false, error: `socket path too long (105 bytes, max 103): ${accents}` })
})

test("state messages round-trip and decode from unknown", () => {
  for (const state of [created, running, exited]) {
    expect(parseState(encodeState(state).trim())).toEqual({ ok: true, value: state })
  }
  expect(encodeState(created)).toBe('{"_tag":"Created"}\n')
  expect(parseState("{nope")).toEqual({ ok: false, error: "state: invalid json" })
  expect(decodeState(null)).toEqual({ ok: false, error: "state: expected object" })
  expect(decodeState([])).toEqual({ ok: false, error: "state: expected object" })
  expect(decodeState({ _tag: "Paused" })).toEqual({ ok: false, error: "state._tag: expected Created, Running or Exited" })
  expect(decodeState({ _tag: "Running", pid: "42", startedAt: 1 })).toEqual({ ok: false, error: "state.pid: expected number" })
  expect(decodeState({ _tag: "Running", pid: 42 })).toEqual({ ok: false, error: "state.startedAt: expected number" })
  expect(decodeState({ _tag: "Exited", finishedAt: 1 })).toEqual({ ok: false, error: "state.code: expected number" })
  expect(decodeState({ _tag: "Exited", code: 1 })).toEqual({ ok: false, error: "state.finishedAt: expected number" })
})


const dirs: string[] = []
const monitors: Monitor[] = []

afterEach(async () => {
  for (const monitor of monitors.splice(0)) {
    monitor.kill("SIGKILL")
    await monitor.done
    monitor.close()
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function start(cmd: readonly string[]) {
  const dir = mkdtempSync(join(tmpdir(), "tsbox-"))
  dirs.push(dir)
  const socketPath = join(dir, "m.sock")
  const logPath = join(dir, "log")
  let clock = Date.UTC(2025, 0, 1)
  const started = await startMonitor({ cmd, logPath, socketPath, now: () => clock++ })
  if (!started.ok) throw new Error(started.error)
  monitors.push(started.value)
  return { monitor: started.value, socketPath, logPath }
}

test("the monitor logs both streams, frames partial lines and records the exit", async () => {
  const { monitor, logPath } = await start(["sh", "-c", "echo out; echo err >&2; printf partial; exit 3"])
  const final = await monitor.done
  expect(final._tag).toBe("Exited")
  expect(final._tag === "Exited" && final.code).toBe(3)
  const records = readFileSync(logPath, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => {
      const parsed = parseLogLine(line)
      if (!parsed.ok) throw new Error(parsed.error)
      return `${parsed.value.stream}:${parsed.value.line}`
    })
    .sort()
  expect(records).toEqual(["stderr:err", "stdout:out", "stdout:partial"])
})

test("another process can ask a running monitor for the state over the Unix socket", async () => {
  const { monitor, socketPath } = await start(["sh", "-c", "exec sleep 30"])
  const whileRunning = await askState(socketPath)
  expect(whileRunning).toEqual({ ok: true, value: monitor.state() })
  expect(whileRunning.ok && whileRunning.value._tag).toBe("Running")

  monitor.kill("SIGTERM")
  const final = await monitor.done
  expect(final._tag === "Exited" && final.code).toBe(143)
  expect(await askState(socketPath)).toEqual({ ok: true, value: final })
})

test("a program that does not exist is an Exited 127 container, not a crash", async () => {
  const { monitor, socketPath } = await start(["tsbox-no-such-program"])
  expect(await monitor.done).toEqual(monitor.state())
  const reply = await askState(socketPath)
  expect(reply.ok && reply.value._tag === "Exited" && reply.value.code).toBe(127)
})

test("asking a monitor that is not there is an error value", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsbox-"))
  dirs.push(dir)
  const reply = await askState(join(dir, "missing.sock"))
  expect(reply.ok).toBe(false)
})

test("a socket path that is too long is refused before anything starts", async () => {
  const long = join(tmpdir(), "x".repeat(120), "m.sock")
  const started = await startMonitor({ cmd: ["echo"], logPath: "/dev/null", socketPath: long, now: () => 0 })
  expect(started.ok).toBe(false)
})
