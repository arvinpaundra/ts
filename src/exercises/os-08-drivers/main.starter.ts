// tsbox has two ways to run a container: the Linux namespace driver (real isolation, real limits) and the
// process-only driver (macOS, and Linux without user namespaces: no isolation at all). Both sit behind one
// Driver interface, and driver.ts and process.ts (given: copy them unchanged) define it. The first draft
// picked the driver with `process.platform === "linux"`, so a Linux box with user namespaces disabled
// crashed at `unshare`, and on macOS `--memory 256m` was accepted and ignored: the container used 4 GB.
// Rules:
// - detectDriver(host) returns { driver, reason }. Checked in this order: platform not "linux" ->
//   process, `<platform> has no namespaces`; no user namespaces -> process, "user namespaces are disabled";
//   no cgroup v2 -> process, "cgroup v2 is not mounted"; otherwise namespace, "linux with user namespaces
//   and cgroup v2".
// - isolationNotice(caps) is undefined for a driver with isolation, and for one without exactly
//   "WARNING: no isolation: this container shares the host's processes, files and network".
// - checkSupported(caps, spec): a driver that does not enforce limits refuses a spec that sets any,
//   with `driver cannot enforce limits: <names>` (memoryBytes, cpuQuota, pids, in that order, only the set ones).
// - makeFakeDriver(clock) is an in-memory Driver with capabilities { isolation: "namespaces",
//   enforcesLimits: true }, name "fake-namespace", pids from 1000 up, and stop giving Exited code 143.
// - runDriverContract(makeDriver) throws an Error whose message starts with "contract: " when a driver
//   breaks a rule. It must check: unknown ids are NotFound for inspect, start and stop; create twice is
//   AlreadyExists; a new container is Created; stop on Created and start on Running are InvalidState
//   (with the state tag); start returns Running with a positive pid and the clock time; stop returns Exited
//   code 143 with the clock time, and inspect agrees with what start and stop returned; stopping an Exited
//   container returns the same state; containers do not affect each other. It stops what it started.
// - The test file runs the contract on both drivers, and on six broken drivers that it must reject.
import { err, ok } from "./driver.ts"
import type { Capabilities, Clock, Driver, ContainerSpec, EnforcingCaps, Result } from "./driver.ts"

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
  return host.platform === "linux"
    ? { driver: "namespace", reason: "linux" }
    : { driver: "process", reason: "not linux" }
}

export function isolationNotice(_caps: Capabilities): string | undefined {
  return undefined
}

export function checkSupported(_caps: Capabilities, _spec: ContainerSpec): Result<void, string> {
  return ok(undefined)
}

export function makeFakeDriver(_clock: Clock): Driver<EnforcingCaps> {
  return {
    name: "fake-namespace",
    capabilities: { isolation: "namespaces", enforcesLimits: true },
    async create() {
      return ok(undefined)
    },
    async start(id) {
      return err({ _tag: "NotFound", id })
    },
    async stop(id) {
      return err({ _tag: "NotFound", id })
    },
    async inspect(id) {
      return err({ _tag: "NotFound", id })
    },
  }
}

export async function runDriverContract(makeDriver: (clock: Clock) => Driver): Promise<void> {
  const driver = makeDriver({ now: () => 0 })
  await driver.inspect("ghost")
}
