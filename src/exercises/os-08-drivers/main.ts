import { err, ok } from "./driver.ts"
import type { Capabilities, Clock, ContainerSpec, ContainerState, Driver, DriverError, EnforcingCaps, Result } from "./driver.ts"


export interface HostInfo {
  readonly platform: string
  readonly userNamespaces: boolean
  readonly cgroupV2: boolean
}

export interface Choice {
  readonly driver: "namespace" | "process"
  readonly reason: string
}

export function detectDriver(host: HostInfo): Choice {
  if (host.platform !== "linux") return { driver: "process", reason: `${host.platform} has no namespaces` }
  if (!host.userNamespaces) return { driver: "process", reason: "user namespaces are disabled" }
  if (!host.cgroupV2) return { driver: "process", reason: "cgroup v2 is not mounted" }
  return { driver: "namespace", reason: "linux with user namespaces and cgroup v2" }
}

export function isolationNotice(caps: Capabilities): string | undefined {
  return caps.isolation === "none"
    ? "WARNING: no isolation: this container shares the host's processes, files and network"
    : undefined
}

export function checkSupported(caps: Capabilities, spec: ContainerSpec): Result<void, string> {
  if (caps.enforcesLimits) return ok(undefined)
  const asked = (["memoryBytes", "cpuQuota", "pids"] as const).filter((key) => spec.limits[key] !== undefined)
  return asked.length === 0 ? ok(undefined) : err(`driver cannot enforce limits: ${asked.join(", ")}`)
}


export function makeFakeDriver(clock: Clock): Driver<EnforcingCaps> {
  const states = new Map<string, ContainerState>()
  let nextPid = 1000
  const notFound = (id: string): Result<never, DriverError> => err({ _tag: "NotFound", id })
  return {
    name: "fake-namespace",
    capabilities: { isolation: "namespaces", enforcesLimits: true },
    async create(spec) {
      if (states.has(spec.id)) return err({ _tag: "AlreadyExists", id: spec.id })
      states.set(spec.id, { _tag: "Created" })
      return ok(undefined)
    },
    async start(id) {
      const state = states.get(id)
      if (state === undefined) return notFound(id)
      if (state._tag !== "Created") return err({ _tag: "InvalidState", id, state: state._tag })
      const running: ContainerState = { _tag: "Running", pid: nextPid++, startedAt: clock.now() }
      states.set(id, running)
      return ok(running)
    },
    async stop(id) {
      const state = states.get(id)
      if (state === undefined) return notFound(id)
      if (state._tag === "Created") return err({ _tag: "InvalidState", id, state: "Created" })
      if (state._tag === "Running") {
        const exited: ContainerState = { _tag: "Exited", code: 143, finishedAt: clock.now() }
        states.set(id, exited)
        return ok(exited)
      }
      return ok(state)
    },
    async inspect(id) {
      const state = states.get(id)
      return state === undefined ? notFound(id) : ok(state)
    },
  }
}


function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`contract: ${message}`)
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export async function runDriverContract(makeDriver: (clock: Clock) => Driver): Promise<void> {
  let time = 1000
  const clock: Clock = { now: () => time }
  const driver = makeDriver(clock)
  const spec = (id: string): ContainerSpec => ({ id, image: "alpine", cmd: ["sleep", "30"], env: {}, limits: {} })
  const started: string[] = []
  try {
    const ghost = await driver.inspect("ghost")
    check(!ghost.ok && ghost.error._tag === "NotFound" && ghost.error.id === "ghost", "inspect of an unknown id is NotFound")
    const ghostStart = await driver.start("ghost")
    check(!ghostStart.ok && ghostStart.error._tag === "NotFound", "start of an unknown id is NotFound")
    const ghostStop = await driver.stop("ghost", 100)
    check(!ghostStop.ok && ghostStop.error._tag === "NotFound", "stop of an unknown id is NotFound")

    check((await driver.create(spec("c1"))).ok, "create succeeds")
    started.push("c1")
    const again = await driver.create(spec("c1"))
    check(!again.ok && again.error._tag === "AlreadyExists", "create twice is AlreadyExists")
    check(same(await driver.inspect("c1"), ok({ _tag: "Created" })), "a new container is Created")
    const early = await driver.stop("c1", 100)
    check(!early.ok && early.error._tag === "InvalidState" && early.error.state === "Created", "stop on Created is InvalidState")

    const running = await driver.start("c1")
    check(
      running.ok &&
        running.value._tag === "Running" &&
        Number.isInteger(running.value.pid) &&
        running.value.pid > 0 &&
        running.value.startedAt === 1000,
      "start returns Running with a pid and the clock time",
    )
    check(same(await driver.inspect("c1"), running), "inspect agrees with what start returned")
    const twice = await driver.start("c1")
    check(!twice.ok && twice.error._tag === "InvalidState" && twice.error.state === "Running", "start twice is InvalidState")

    time = 1500
    const stopped = await driver.stop("c1", 2000)
    check(
      stopped.ok && stopped.value._tag === "Exited" && stopped.value.code === 143 && stopped.value.finishedAt === 1500,
      "stop returns Exited with code 143 once the process is gone",
    )
    check(same(await driver.inspect("c1"), stopped), "inspect agrees with what stop returned")
    check(same(await driver.stop("c1", 100), stopped), "stopping an Exited container changes nothing")

    check((await driver.create(spec("c2"))).ok, "a second container can be created")
    started.push("c2")
    check(same(await driver.inspect("c2"), ok({ _tag: "Created" })), "a second container starts Created")
    check(same(await driver.inspect("c1"), stopped), "the first container is unchanged")
  } finally {
    for (const id of started) await driver.stop(id, 100)
  }
}
