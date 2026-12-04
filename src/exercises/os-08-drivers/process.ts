import { err, ok } from "./driver.ts"
import type { Capabilities, Clock, ContainerSpec, ContainerState, Driver, DriverError, Result } from "./driver.ts"

export const processCaps = { isolation: "none", enforcesLimits: false } as const satisfies Capabilities

interface Entry {
  readonly spec: ContainerSpec
  state: ContainerState
  child: Bun.Subprocess<"ignore", "ignore", "ignore"> | undefined
  exited: Promise<number> | undefined
}

export function makeProcessDriver(clock: Clock): Driver<typeof processCaps> {
  const entries = new Map<string, Entry>()
  const notFound = (id: string): Result<never, DriverError> => err({ _tag: "NotFound", id })

  return {
    name: "process",
    capabilities: processCaps,

    async create(spec) {
      if (entries.has(spec.id)) return err({ _tag: "AlreadyExists", id: spec.id })
      entries.set(spec.id, { spec, state: { _tag: "Created" }, child: undefined, exited: undefined })
      return ok(undefined)
    },

    async start(id) {
      const entry = entries.get(id)
      if (entry === undefined) return notFound(id)
      if (entry.state._tag !== "Created") return err({ _tag: "InvalidState", id, state: entry.state._tag })
      let child: Bun.Subprocess<"ignore", "ignore", "ignore">
      try {
        child = Bun.spawn([...entry.spec.cmd], {
          env: { ...process.env, ...entry.spec.env },
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
        })
      } catch (cause) {
        return err({ _tag: "SpawnFailed", id, message: cause instanceof Error ? cause.message : String(cause) })
      }
      entry.child = child
      entry.state = { _tag: "Running", pid: child.pid, startedAt: clock.now() }
      entry.exited = child.exited.then((code) => {
        entry.state = { _tag: "Exited", code, finishedAt: clock.now() }
        return code
      })
      return ok(entry.state)
    },

    async stop(id, graceMs) {
      const entry = entries.get(id)
      if (entry === undefined) return notFound(id)
      if (entry.state._tag === "Created") return err({ _tag: "InvalidState", id, state: "Created" })
      const { child, exited } = entry
      if (entry.state._tag === "Running" && child !== undefined && exited !== undefined) {
        child.kill("SIGTERM")
        let timer: ReturnType<typeof setTimeout> | undefined
        const timedOut = new Promise<"timeout">((resolve) => {
          timer = setTimeout(() => resolve("timeout"), graceMs)
        })
        if ((await Promise.race([exited, timedOut])) === "timeout") child.kill("SIGKILL")
        clearTimeout(timer)
        await exited
      }
      return ok(entry.state)
    },

    async inspect(id) {
      const entry = entries.get(id)
      return entry === undefined ? notFound(id) : ok(entry.state)
    },
  }
}
