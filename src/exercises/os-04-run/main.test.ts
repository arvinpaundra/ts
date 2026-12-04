import { expect, test } from "bun:test"
import { planRun, shellQuote, toUnshareArgv } from "./main.ts"
import type { ContainerSpec, RunPaths } from "./main.ts"

const spec: ContainerSpec = {
  id: "web-1",
  image: "alpine:3.20",
  cmd: ["echo", "hello world"],
  env: { ZED: "last", APP_MODE: "prod" },
  limits: {},
}
const paths: RunPaths = {
  root: "/home/u/.local/share/tsbox/containers",
  layers: ["/store/layers/app", "/store/layers/base"],
  overlay: "kernel",
}
const dir = "/home/u/.local/share/tsbox/containers/web-1"

function planOf(s: ContainerSpec, p: RunPaths) {
  const plan = planRun(s, p)
  if (!plan.ok) throw new Error(plan.error)
  return plan.value
}

test("the plan creates upper, work and merged under the container directory, in order", () => {
  const plan = planOf(spec, paths)
  expect(plan.dirs).toEqual([dir, `${dir}/upper`, `${dir}/work`, `${dir}/merged`])
  expect(plan.rootfs).toBe(`${dir}/merged`)
})

test("mounts come in order: overlay first, then proc and dev inside it", () => {
  expect(planOf(spec, paths).mounts).toEqual([
    {
      _tag: "Overlay",
      driver: "kernel",
      lower: ["/store/layers/app", "/store/layers/base"],
      upper: `${dir}/upper`,
      work: `${dir}/work`,
      target: `${dir}/merged`,
    },
    { _tag: "Proc", target: `${dir}/merged/proc` },
    { _tag: "Tmpfs", target: `${dir}/merged/dev`, options: "mode=755" },
  ])
})

test("rootless flags: a user namespace mapping us to root, plus mount, pid, uts and ipc", () => {
  expect(planOf(spec, paths).flags).toEqual(["--user", "--map-root-user", "--mount", "--pid", "--fork", "--uts", "--ipc"])
})

test("env is sorted by name and gets a default PATH that the spec can override", () => {
  expect(planOf(spec, paths).env).toEqual([
    "APP_MODE=prod",
    "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "ZED=last",
  ])
  expect(planOf({ ...spec, env: { PATH: "/opt/bin" } }, paths).env).toEqual(["PATH=/opt/bin"])
})

test("the unshare argv, exactly", () => {
  const argv = toUnshareArgv(planOf(spec, paths))
  const script = [
    "set -eu",
    `mount -t overlay overlay -o 'lowerdir=/store/layers/app:/store/layers/base,upperdir=${dir}/upper,workdir=${dir}/work,userxattr' '${dir}/merged'`,
    `mount -t proc proc '${dir}/merged/proc'`,
    `mount -t tmpfs -o 'mode=755' tmpfs '${dir}/merged/dev'`,
    `exec env -i 'APP_MODE=prod' 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' 'ZED=last' chroot '${dir}/merged' "$@"`,
  ].join("\n")
  expect(argv).toEqual([
    "unshare", "--user", "--map-root-user", "--mount", "--pid", "--fork", "--uts", "--ipc",
    "--", "sh", "-c", script, "tsbox-init", "echo", "hello world",
  ])
})

test("fuse-overlayfs is used when the kernel overlay is not available", () => {
  const argv = toUnshareArgv(planOf(spec, { ...paths, overlay: "fuse" }))
  const script = argv[argv.indexOf("-c") + 1] ?? ""
  expect(script.split("\n")[1]).toBe(
    `fuse-overlayfs -o 'lowerdir=/store/layers/app:/store/layers/base,upperdir=${dir}/upper,workdir=${dir}/work' '${dir}/merged'`,
  )
  expect(script.includes("userxattr")).toBe(false)
})

test("the command is passed as arguments, never spliced into the script", () => {
  const nasty = ["sh", "-c", "echo $(whoami); 'rm' -rf /"]
  const argv = toUnshareArgv(planOf({ ...spec, cmd: nasty }, paths))
  const script = argv[argv.indexOf("-c") + 1] ?? ""
  expect(script.includes("whoami")).toBe(false)
  expect(argv.slice(-4)).toEqual(["tsbox-init", ...nasty])
})

test("paths and env values with quotes are quoted, not interpreted", () => {
  expect(shellQuote("it's here")).toBe(`'it'\\''s here'`)
  const odd = toUnshareArgv(planOf({ ...spec, env: { MSG: "a'b; reboot" } }, { ...paths, root: "/data/my dir" }))
  const script = odd[odd.indexOf("-c") + 1] ?? ""
  expect(script.includes(`'MSG=a'\\''b; reboot'`)).toBe(true)
  expect(script.includes(`'/data/my dir/web-1/merged/proc'`)).toBe(true)
})

test("bad input is an error value, not a plan", () => {
  expect(planRun({ ...spec, id: "../etc" }, paths)).toEqual({ ok: false, error: "invalid container id: ../etc" })
  expect(planRun({ ...spec, cmd: [] }, paths)).toEqual({ ok: false, error: "empty command" })
  expect(planRun(spec, { ...paths, layers: [] })).toEqual({ ok: false, error: "image has no layers" })
  expect(planRun(spec, { ...paths, layers: ["/a,b"] })).toEqual({
    ok: false,
    error: "layer path cannot contain ':' or ',': /a,b",
  })
  expect(planRun({ ...spec, env: { "BAD-NAME": "x" } }, paths)).toEqual({ ok: false, error: "invalid env name: BAD-NAME" })
})
