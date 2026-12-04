// `tsbox run` must start a container without root. The functional core turns a ContainerSpec into a
// RunPlan (plain data: directories, mounts in order, namespace flags, env), and `toUnshareArgv` turns
// the plan into the argv of one `unshare` call. A thin shell (shown on the lesson page) creates the
// directories and spawns that argv on Linux. Tests here only check data, so they run on macOS.
// The first draft built one big shell string: a command containing `$(...)` ran on the HOST.
//
// Rules:
// - planRun(spec, paths) returns Result; errors, checked in this order:
//   `invalid container id: <id>` (ids match /^[a-z0-9][a-z0-9_-]{0,62}$/), "empty command",
//   "image has no layers", "layer path cannot contain ':' or ',': <path>" (they would corrupt the
//   overlay lowerdir list), `invalid env name: <name>` (names match /^[A-Za-z_][A-Za-z0-9_]*$/).
// - dirs, in order: <root>/<id>, then upper, work, merged inside it. rootfs is the merged dir.
// - mounts, in order: Overlay (lower = paths.layers as given, top layer first; driver = paths.overlay)
//   on merged, Proc on merged/proc, Tmpfs on merged/dev with options "mode=755".
// - flags: --user --map-root-user --mount --pid --fork --uts --ipc, in that order.
// - env: "NAME=value" sorted by name, with a default PATH of
//   /usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin that spec.env may override.
// - toUnshareArgv(plan) = ["unshare", ...flags, "--", "sh", "-c", script, "tsbox-init", ...cmd].
//   The script has these lines joined by "\n", every path and env entry wrapped by shellQuote:
//     set -eu
//     mount -t overlay overlay -o '<lowerdir=a:b,upperdir=U,workdir=W,userxattr>' '<merged>'
//       (driver "fuse": fuse-overlayfs -o '<lowerdir=a:b,upperdir=U,workdir=W>' '<merged>', no userxattr)
//     mount -t proc proc '<merged>/proc'
//     mount -t tmpfs -o 'mode=755' tmpfs '<merged>/dev'
//     exec env -i '<NAME=value>' ... chroot '<merged>' "$@"
//   The command is NEVER part of the script text: it arrives as "$@".
// - shellQuote(text): wrap in single quotes; each ' inside becomes '\''.
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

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

export function planRun(_spec: ContainerSpec, _paths: RunPaths): Result<RunPlan, string> {
  throw new Error("not implemented")
}

export function shellQuote(text: string): string {
  return `"${text}"`
}

export function toUnshareArgv(plan: RunPlan): string[] {
  return ["unshare", "--user", "sh", "-c", plan.cmd.join(" ")]
}
