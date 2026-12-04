export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface Limits {
  readonly memoryBytes?: number
  readonly cpuQuota?: number
  readonly pids?: number
}

export interface CgroupWrite {
  readonly file: string
  readonly value: string
}

export const CPU_PERIOD_US = 100_000

const isPositiveInt = (n: number): boolean => Number.isSafeInteger(n) && n > 0

export function limitWrites(limits: Limits): Result<readonly CgroupWrite[], string> {
  const writes: CgroupWrite[] = []
  if (limits.memoryBytes !== undefined) {
    if (!isPositiveInt(limits.memoryBytes)) return err("memoryBytes must be a positive integer")
    writes.push({ file: "memory.max", value: String(limits.memoryBytes) })
    writes.push({ file: "memory.swap.max", value: "0" })
  }
  if (limits.cpuQuota !== undefined) {
    if (!Number.isSafeInteger(limits.cpuQuota) || limits.cpuQuota < 1000) return err("cpuQuota must be an integer >= 1000")
    writes.push({ file: "cpu.max", value: `${limits.cpuQuota} ${CPU_PERIOD_US}` })
  }
  if (limits.pids !== undefined) {
    if (!isPositiveInt(limits.pids)) return err("pids must be a positive integer")
    writes.push({ file: "pids.max", value: String(limits.pids) })
  }
  return ok(writes)
}

export const procsWrite = (pid: number): CgroupWrite => ({ file: "cgroup.procs", value: String(pid) })

export interface CpuMax {
  readonly quotaUs: number | null
  readonly periodUs: number
}

export function parseCpuMax(text: string): Result<CpuMax, string> {
  const parts = text.trim().split(/\s+/)
  const [quota, period] = parts
  if (parts.length !== 2 || quota === undefined || period === undefined) return err(`bad cpu.max: ${text.trim()}`)
  const periodUs = Number(period)
  if (!isPositiveInt(periodUs)) return err(`bad cpu.max: ${text.trim()}`)
  if (quota === "max") return ok({ quotaUs: null, periodUs })
  const quotaUs = Number(quota)
  if (!isPositiveInt(quotaUs)) return err(`bad cpu.max: ${text.trim()}`)
  return ok({ quotaUs, periodUs })
}

export interface MemoryEvents {
  readonly low: number
  readonly high: number
  readonly max: number
  readonly oom: number
  readonly oomKill: number
}

export function parseMemoryEvents(text: string): Result<MemoryEvents, string> {
  const counts = new Map<string, number>()
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue
    const [key, raw, ...rest] = line.trim().split(/\s+/)
    const value = Number(raw)
    if (key === undefined || raw === undefined || rest.length > 0 || !Number.isSafeInteger(value) || value < 0) {
      return err(`bad memory.events line: ${line}`)
    }
    counts.set(key, value)
  }
  return ok({
    low: counts.get("low") ?? 0,
    high: counts.get("high") ?? 0,
    max: counts.get("max") ?? 0,
    oom: counts.get("oom") ?? 0,
    oomKill: counts.get("oom_kill") ?? 0,
  })
}


export interface FsPort {
  mkdir(path: string): Promise<void>
  write(path: string, text: string): Promise<void>
  read(path: string): Promise<string>
}

export type ApplyError = { readonly file: string; readonly message: string }

export async function applyLimits(
  dir: string,
  writes: readonly CgroupWrite[],
  fs: FsPort,
): Promise<Result<void, ApplyError>> {
  try {
    await fs.mkdir(dir)
  } catch (cause) {
    return err({ file: dir, message: cause instanceof Error ? cause.message : String(cause) })
  }
  for (const write of writes) {
    try {
      await fs.write(`${dir}/${write.file}`, write.value)
    } catch (cause) {
      return err({ file: write.file, message: cause instanceof Error ? cause.message : String(cause) })
    }
  }
  return ok(undefined)
}

export interface Usage {
  readonly memoryCurrent: number
  readonly events: MemoryEvents
}

export async function readUsage(dir: string, fs: FsPort): Promise<Result<Usage, string>> {
  const current = Number((await fs.read(`${dir}/memory.current`)).trim())
  if (!Number.isSafeInteger(current) || current < 0) return err("bad memory.current")
  const events = parseMemoryEvents(await fs.read(`${dir}/memory.events`))
  if (!events.ok) return events
  return ok({ memoryCurrent: current, events: events.value })
}
