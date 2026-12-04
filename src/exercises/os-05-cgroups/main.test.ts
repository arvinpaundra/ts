import { expect, test } from "bun:test"
import { applyLimits, limitWrites, parseCpuMax, parseMemoryEvents, procsWrite, readUsage } from "./main.ts"
import type { FsPort } from "./main.ts"

function fakeFs(files: Record<string, string> = {}, refuse: readonly string[] = []) {
  const calls: string[] = []
  const store = new Map(Object.entries(files))
  const fs: FsPort = {
    async mkdir(path) {
      calls.push(`mkdir ${path}`)
    },
    async write(path, text) {
      calls.push(`write ${path} ${text}`)
      if (refuse.some((suffix) => path.endsWith(suffix))) throw new Error(`EACCES: ${path}`)
      store.set(path, text)
    },
    async read(path) {
      const text = store.get(path)
      if (text === undefined) throw new Error(`ENOENT: ${path}`)
      return text
    },
  }
  return { fs, calls, store }
}

test("limitWrites turns limits into files, memory first, with swap off", () => {
  expect(limitWrites({ memoryBytes: 268435456, cpuQuota: 50000, pids: 64 })).toEqual({
    ok: true,
    value: [
      { file: "memory.max", value: "268435456" },
      { file: "memory.swap.max", value: "0" },
      { file: "cpu.max", value: "50000 100000" },
      { file: "pids.max", value: "64" },
    ],
  })
})

test("limitWrites skips absent limits and accepts none", () => {
  expect(limitWrites({})).toEqual({ ok: true, value: [] })
  expect(limitWrites({ pids: 8 })).toEqual({ ok: true, value: [{ file: "pids.max", value: "8" }] })
  expect(limitWrites({ cpuQuota: 1000 })).toEqual({ ok: true, value: [{ file: "cpu.max", value: "1000 100000" }] })
})

test("limitWrites rejects values the kernel would misread", () => {
  expect(limitWrites({ memoryBytes: -5 })).toEqual({ ok: false, error: "memoryBytes must be a positive integer" })
  expect(limitWrites({ memoryBytes: 0 })).toEqual({ ok: false, error: "memoryBytes must be a positive integer" })
  expect(limitWrites({ memoryBytes: 1.5 })).toEqual({ ok: false, error: "memoryBytes must be a positive integer" })
  expect(limitWrites({ cpuQuota: 0.5 })).toEqual({ ok: false, error: "cpuQuota must be an integer >= 1000" })
  expect(limitWrites({ cpuQuota: 999 })).toEqual({ ok: false, error: "cpuQuota must be an integer >= 1000" })
  expect(limitWrites({ pids: 0 })).toEqual({ ok: false, error: "pids must be a positive integer" })
  expect(limitWrites({ pids: Number.NaN })).toEqual({ ok: false, error: "pids must be a positive integer" })
  expect(limitWrites({ memoryBytes: -1, pids: 0 })).toEqual({ ok: false, error: "memoryBytes must be a positive integer" })
})

test("procsWrite names the pid file", () => {
  expect(procsWrite(4242)).toEqual({ file: "cgroup.procs", value: "4242" })
})

test("parseCpuMax reads a quota or max", () => {
  expect(parseCpuMax("50000 100000\n")).toEqual({ ok: true, value: { quotaUs: 50000, periodUs: 100000 } })
  expect(parseCpuMax("max 100000\n")).toEqual({ ok: true, value: { quotaUs: null, periodUs: 100000 } })
})

test("parseCpuMax rejects anything else", () => {
  for (const bad of ["", "max", "50000", "1 2 3", "abc 100000", "50000 0", "0 100000", "-1 100000", "50000 1e5x"]) {
    expect(parseCpuMax(`${bad}\n`)).toEqual({ ok: false, error: `bad cpu.max: ${bad}` })
  }
})

test("parseMemoryEvents reads the counters, defaulting missing keys to 0", () => {
  const text = "low 0\nhigh 2\nmax 31\noom 1\noom_kill 1\n"
  expect(parseMemoryEvents(text)).toEqual({ ok: true, value: { low: 0, high: 2, max: 31, oom: 1, oomKill: 1 } })
  expect(parseMemoryEvents("oom_kill 3\nfuture_counter 9\n")).toEqual({
    ok: true,
    value: { low: 0, high: 0, max: 0, oom: 0, oomKill: 3 },
  })
  expect(parseMemoryEvents("")).toEqual({ ok: true, value: { low: 0, high: 0, max: 0, oom: 0, oomKill: 0 } })
})

test("parseMemoryEvents rejects a malformed line", () => {
  expect(parseMemoryEvents("low 0\noom_kill x\n")).toEqual({ ok: false, error: "bad memory.events line: oom_kill x" })
  expect(parseMemoryEvents("oom_kill\n")).toEqual({ ok: false, error: "bad memory.events line: oom_kill" })
  expect(parseMemoryEvents("oom_kill -1\n")).toEqual({ ok: false, error: "bad memory.events line: oom_kill -1" })
})

test("applyLimits creates the directory, then writes in order", async () => {
  const { fs, calls } = fakeFs()
  const writes = limitWrites({ memoryBytes: 1048576, pids: 16 })
  if (!writes.ok) throw new Error(writes.error)
  const done = await applyLimits("/cg/tsbox-a", [...writes.value, procsWrite(77)], fs)
  expect(done).toEqual({ ok: true, value: undefined })
  expect(calls).toEqual([
    "mkdir /cg/tsbox-a",
    "write /cg/tsbox-a/memory.max 1048576",
    "write /cg/tsbox-a/memory.swap.max 0",
    "write /cg/tsbox-a/pids.max 16",
    "write /cg/tsbox-a/cgroup.procs 77",
  ])
})

test("applyLimits stops at the first refused write and says which file", async () => {
  const { fs, calls } = fakeFs({}, ["cpu.max"])
  const done = await applyLimits(
    "/cg/x",
    [
      { file: "memory.max", value: "1048576" },
      { file: "cpu.max", value: "50000 100000" },
      { file: "pids.max", value: "8" },
    ],
    fs,
  )
  expect(done).toEqual({ ok: false, error: { file: "cpu.max", message: "EACCES: /cg/x/cpu.max" } })
  expect(calls).toEqual(["mkdir /cg/x", "write /cg/x/memory.max 1048576", "write /cg/x/cpu.max 50000 100000"])
})

test("applyLimits reports a failed mkdir with the directory", async () => {
  const fs: FsPort = {
    async mkdir() {
      throw new Error("EACCES: /cg")
    },
    async write() {},
    async read() {
      return ""
    },
  }
  expect(await applyLimits("/cg", [{ file: "pids.max", value: "8" }], fs)).toEqual({
    ok: false,
    error: { file: "/cg", message: "EACCES: /cg" },
  })
})

test("readUsage combines memory.current and memory.events", async () => {
  const { fs } = fakeFs({
    "/cg/a/memory.current": "73728\n",
    "/cg/a/memory.events": "low 0\nhigh 0\nmax 4\noom 1\noom_kill 1\n",
  })
  expect(await readUsage("/cg/a", fs)).toEqual({
    ok: true,
    value: { memoryCurrent: 73728, events: { low: 0, high: 0, max: 4, oom: 1, oomKill: 1 } },
  })
})

test("readUsage reports bad input instead of NaN", async () => {
  const bad = fakeFs({ "/cg/a/memory.current": "lots\n", "/cg/a/memory.events": "" })
  expect(await readUsage("/cg/a", bad.fs)).toEqual({ ok: false, error: "bad memory.current" })
  const badEvents = fakeFs({ "/cg/a/memory.current": "1\n", "/cg/a/memory.events": "max x\n" })
  expect(await readUsage("/cg/a", badEvents.fs)).toEqual({ ok: false, error: "bad memory.events line: max x" })
})
