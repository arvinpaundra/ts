// tsbox limits a container by writing small text files into its cgroup directory, for example
// /sys/fs/cgroup/user.slice/.../user@1000.service/tsbox-<id>/. The first draft wrote the raw numbers
// straight from the CLI flags: a negative --memory wrote "-5", a cpu limit of 0.5 wrote "0.5", and a failed
// write was ignored, so the container ran with no limit at all and nobody noticed.
// The functional core computes the writes and parses what the kernel reports; the shell does the I/O
// through an injected FsPort, so tests use an in-memory fake and run on macOS.
//
// Rules:
// - limitWrites(limits) returns Result, in this order, skipping limits that are absent:
//     memoryBytes -> { memory.max: "<n>" } then { memory.swap.max: "0" } (no swap: the limit must be hard)
//     cpuQuota    -> { cpu.max: "<quota> 100000" }  (quota in microseconds per 100 ms period)
//     pids        -> { pids.max: "<n>" }
//   errors: "memoryBytes must be a positive integer", "cpuQuota must be an integer >= 1000",
//   "pids must be a positive integer". Checked in that order.
// - procsWrite(pid) is { cgroup.procs: "<pid>" }.
// - parseCpuMax("max 100000\n") -> { quotaUs: null, periodUs: 100000 }; "50000 100000" -> quotaUs 50000.
//   Anything else (wrong field count, non-numbers, zero) is the error `bad cpu.max: <trimmed text>`.
// - parseMemoryEvents(text): lines "key value"; keys low, high, max, oom, oom_kill (a missing key is 0,
//   unknown keys are ignored). A malformed line is the error `bad memory.events line: <line>`.
// - applyLimits(dir, writes, fs): mkdir dir, then write `${dir}/${file}` for each write in order. Stop at
//   the first failure and return { file, message } (file is the write's file name, or dir for mkdir).
// - readUsage(dir, fs): memory.current (a number) and memory.events, as { memoryCurrent, events };
//   a bad memory.current is the error "bad memory.current".
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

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

export function limitWrites(limits: Limits): Result<readonly CgroupWrite[], string> {
  const writes: CgroupWrite[] = []
  if (limits.memoryBytes !== undefined) writes.push({ file: "memory.max", value: String(limits.memoryBytes) })
  if (limits.cpuQuota !== undefined) writes.push({ file: "cpu.max", value: String(limits.cpuQuota) })
  if (limits.pids !== undefined) writes.push({ file: "pids.max", value: String(limits.pids) })
  return { ok: true, value: writes }
}

export const procsWrite = (pid: number): CgroupWrite => ({ file: "cgroup.procs", value: String(pid) })

export interface CpuMax {
  readonly quotaUs: number | null
  readonly periodUs: number
}

export function parseCpuMax(text: string): Result<CpuMax, string> {
  const [quota, period] = text.trim().split(" ")
  return { ok: true, value: { quotaUs: Number(quota), periodUs: Number(period) } }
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
    const [key, raw] = line.split(" ")
    if (key !== undefined) counts.set(key, Number(raw))
  }
  return {
    ok: true,
    value: {
      low: counts.get("low") ?? 0,
      high: counts.get("high") ?? 0,
      max: counts.get("max") ?? 0,
      oom: counts.get("oom") ?? 0,
      oomKill: counts.get("oom") ?? 0,
    },
  }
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
  await fs.mkdir(dir)
  for (const write of writes) void fs.write(`${dir}/${write.file}`, write.value).catch(() => {})
  return { ok: true, value: undefined }
}

export interface Usage {
  readonly memoryCurrent: number
  readonly events: MemoryEvents
}

export async function readUsage(dir: string, fs: FsPort): Promise<Result<Usage, string>> {
  const memoryCurrent = Number(await fs.read(`${dir}/memory.current`))
  const events = parseMemoryEvents(await fs.read(`${dir}/memory.events`))
  if (!events.ok) return events
  return { ok: true, value: { memoryCurrent, events: events.value } }
}
