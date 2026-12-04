import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, existsSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createLimited, ok } from "./driver.ts"
import type { Capabilities, Clock, ContainerSpec, Driver } from "./driver.ts"
import { checkSupported, detectDriver, isolationNotice, makeFakeDriver, runDriverContract } from "./main.ts"
import { makeProcessDriver, processCaps } from "./process.ts"

const spec = (overrides: Partial<ContainerSpec> = {}): ContainerSpec => ({
  id: "c1",
  image: "alpine",
  cmd: ["sleep", "30"],
  env: {},
  limits: {},
  ...overrides,
})

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

test("the process driver passes the contract", async () => {
  await runDriverContract((clock) => makeProcessDriver(clock))
})

test("the fake namespace driver passes the same contract", async () => {
  await runDriverContract((clock) => makeFakeDriver(clock))
})

const exited = { _tag: "Exited", code: 0, finishedAt: 0 } as const

function mutate(base: Driver, patch: Partial<Driver>): Driver {
  return { ...base, ...patch }
}

const mutants: ReadonlyArray<readonly [string, (base: Driver) => Driver, string]> = [
  [
    "create ignores duplicates",
    (base) =>
      mutate(base, {
        async create(s) {
          await base.create(s)
          return ok(undefined)
        },
      }),
    "create twice is AlreadyExists",
  ],
  [
    "start twice is accepted",
    (base) =>
      mutate(base, {
        async start(id) {
          const result = await base.start(id)
          return result.ok ? result : base.inspect(id)
        },
      }),
    "start twice is InvalidState",
  ],
  [
    "stop of an unknown id succeeds",
    (base) =>
      mutate(base, {
        async stop(id, graceMs) {
          const result = await base.stop(id, graceMs)
          return !result.ok && result.error._tag === "NotFound" ? ok(exited) : result
        },
      }),
    "stop of an unknown id is NotFound",
  ],
  [
    "stop on a Created container succeeds",
    (base) =>
      mutate(base, {
        async stop(id, graceMs) {
          const result = await base.stop(id, graceMs)
          return !result.ok && result.error._tag === "InvalidState" ? ok(exited) : result
        },
      }),
    "stop on Created is InvalidState",
  ],
  [
    "inspect still says Running after stop",
    (base) =>
      mutate(base, {
        async inspect(id) {
          const result = await base.inspect(id)
          return result.ok && result.value._tag === "Exited" ? ok({ _tag: "Running", pid: 1, startedAt: 0 }) : result
        },
      }),
    "inspect agrees with what stop returned",
  ],
  [
    "stop returns before the process is gone",
    (base) =>
      mutate(base, {
        async stop(id, graceMs) {
          const before = await base.inspect(id)
          if (!before.ok || before.value._tag !== "Running") return base.stop(id, graceMs)
          void base.stop(id, graceMs)
          return before
        },
      }),
    "stop returns Exited",
  ],
]

for (const [name, make, expected] of mutants) {
  test(`the contract catches a broken driver: ${name}`, async () => {
    await expect(runDriverContract((clock) => make(makeProcessDriver(clock)))).rejects.toThrow(expected)
  })
}

test("the process driver records a natural exit with the injected clock", async () => {
  let time = 10
  const clock: Clock = { now: () => time }
  const driver = makeProcessDriver(clock)
  await driver.create(spec({ cmd: ["sh", "-c", "exit 3"] }))
  await driver.start("c1")
  time = 99
  for (let i = 0; i < 200; i++) {
    const state = await driver.inspect("c1")
    if (state.ok && state.value._tag === "Exited") break
    await Bun.sleep(10)
  }
  expect(await driver.inspect("c1")).toEqual({ ok: true, value: { _tag: "Exited", code: 3, finishedAt: 99 } })
})

test("a program that cannot start is SpawnFailed and the container stays Created", async () => {
  const driver = makeProcessDriver({ now: () => 0 })
  await driver.create(spec({ cmd: ["tsbox-no-such-program"] }))
  const started = await driver.start("c1")
  expect(!started.ok && started.error._tag).toBe("SpawnFailed")
  expect(await driver.inspect("c1")).toEqual({ ok: true, value: { _tag: "Created" } })
})

test("stop escalates to SIGKILL when the process ignores SIGTERM", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsbox-"))
  dirs.push(dir)
  const marker = join(dir, "ready")
  const driver = makeProcessDriver({ now: () => 0 })
  await driver.create(spec({ cmd: ["sh", "-c", "trap '' TERM; touch \"$1\"; exec sleep 30", "sh", marker] }))
  await driver.start("c1")
  for (let i = 0; i < 300 && !existsSync(marker); i++) await Bun.sleep(10)
  expect(existsSync(marker)).toBe(true)
  const began = performance.now()
  const stopped = await driver.stop("c1", 150)
  expect(stopped).toEqual({ ok: true, value: { _tag: "Exited", code: 137, finishedAt: 0 } })
  expect(performance.now() - began >= 140).toBe(true)
})

test("the host decides the driver", () => {
  expect(detectDriver({ platform: "darwin", userNamespaces: false, cgroupV2: false })).toEqual({
    driver: "process",
    reason: "darwin has no namespaces",
  })
  expect(detectDriver({ platform: "linux", userNamespaces: false, cgroupV2: true })).toEqual({
    driver: "process",
    reason: "user namespaces are disabled",
  })
  expect(detectDriver({ platform: "linux", userNamespaces: true, cgroupV2: false })).toEqual({
    driver: "process",
    reason: "cgroup v2 is not mounted",
  })
  expect(detectDriver({ platform: "linux", userNamespaces: true, cgroupV2: true })).toEqual({
    driver: "namespace",
    reason: "linux with user namespaces and cgroup v2",
  })
})

test("a driver without isolation says so, and one with isolation stays quiet", () => {
  expect(isolationNotice(processCaps)).toBe("WARNING: no isolation: this container shares the host's processes, files and network")
  expect(isolationNotice({ isolation: "namespaces", enforcesLimits: true })).toBe(undefined)
})

test("limits are refused when the driver cannot enforce them", () => {
  const limited = spec({ limits: { memoryBytes: 1048576, pids: 8 } })
  expect(checkSupported(processCaps, limited)).toEqual({ ok: false, error: "driver cannot enforce limits: memoryBytes, pids" })
  expect(checkSupported(processCaps, spec())).toEqual({ ok: true, value: undefined })
  expect(checkSupported({ isolation: "namespaces", enforcesLimits: true }, limited)).toEqual({ ok: true, value: undefined })
})

test("capabilities are in the type, so the compiler refuses the wrong driver", async () => {
  const fake = makeFakeDriver({ now: () => 0 })
  const caps: Capabilities = fake.capabilities
  expect(caps.isolation).toBe("namespaces")
  expect(await createLimited(fake, spec())).toEqual({ ok: true, value: undefined })

  const process = makeProcessDriver({ now: () => 0 })
  // @ts-expect-error: the process driver does not isolate or enforce limits
  void createLimited(process, spec())
})
