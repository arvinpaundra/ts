export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface ContainerSpec {
  readonly id: string
  readonly image: string
  readonly cmd: readonly string[]
  readonly env: Readonly<Record<string, string>>
  readonly limits: { readonly memoryBytes?: number; readonly cpuQuota?: number; readonly pids?: number }
}

export interface RunPaths {
  readonly root: string
  readonly layers: readonly string[]
  readonly overlay: "kernel" | "fuse"
}

export type Mount =
  | {
      readonly _tag: "Overlay"
      readonly driver: "kernel" | "fuse"
      readonly lower: readonly string[]
      readonly upper: string
      readonly work: string
      readonly target: string
    }
  | { readonly _tag: "Proc"; readonly target: string }
  | { readonly _tag: "Tmpfs"; readonly target: string; readonly options: string }

export interface RunPlan {
  readonly rootfs: string
  readonly dirs: readonly string[]
  readonly mounts: readonly Mount[]
  readonly flags: readonly string[]
  readonly env: readonly string[]
  readonly cmd: readonly string[]
}

const ID = /^[a-z0-9][a-z0-9_-]{0,62}$/
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/
const DEFAULT_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

export function planRun(spec: ContainerSpec, paths: RunPaths): Result<RunPlan, string> {
  if (!ID.test(spec.id)) return err(`invalid container id: ${spec.id}`)
  if (spec.cmd.length === 0) return err("empty command")
  if (paths.layers.length === 0) return err("image has no layers")
  for (const layer of paths.layers) {
    if (layer.includes(":") || layer.includes(",")) return err(`layer path cannot contain ':' or ',': ${layer}`)
  }
  for (const name of Object.keys(spec.env)) {
    if (!ENV_NAME.test(name)) return err(`invalid env name: ${name}`)
  }

  const dir = `${paths.root}/${spec.id}`
  const upper = `${dir}/upper`
  const work = `${dir}/work`
  const merged = `${dir}/merged`
  const env = Object.entries({ PATH: DEFAULT_PATH, ...spec.env })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)

  return ok({
    rootfs: merged,
    dirs: [dir, upper, work, merged],
    mounts: [
      { _tag: "Overlay", driver: paths.overlay, lower: paths.layers, upper, work, target: merged },
      { _tag: "Proc", target: `${merged}/proc` },
      { _tag: "Tmpfs", target: `${merged}/dev`, options: "mode=755" },
    ],
    flags: ["--user", "--map-root-user", "--mount", "--pid", "--fork", "--uts", "--ipc"],
    env,
    cmd: spec.cmd,
  })
}

export function shellQuote(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`
}

function mountLine(mount: Mount): string {
  switch (mount._tag) {
    case "Overlay": {
      const options = `lowerdir=${mount.lower.join(":")},upperdir=${mount.upper},workdir=${mount.work}`
      return mount.driver === "kernel"
        ? `mount -t overlay overlay -o ${shellQuote(`${options},userxattr`)} ${shellQuote(mount.target)}`
        : `fuse-overlayfs -o ${shellQuote(options)} ${shellQuote(mount.target)}`
    }
    case "Proc":
      return `mount -t proc proc ${shellQuote(mount.target)}`
    case "Tmpfs":
      return `mount -t tmpfs -o ${shellQuote(mount.options)} tmpfs ${shellQuote(mount.target)}`
  }
}

export function toUnshareArgv(plan: RunPlan): string[] {
  const script = [
    "set -eu",
    ...plan.mounts.map(mountLine),
    `exec env -i ${plan.env.map(shellQuote).join(" ")} chroot ${shellQuote(plan.rootfs)} "$@"`,
  ].join("\n")
  return ["unshare", ...plan.flags, "--", "sh", "-c", script, "tsbox-init", ...plan.cmd]
}
