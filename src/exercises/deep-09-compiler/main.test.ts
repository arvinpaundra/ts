import { expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { JobStatus } from "./status.ts"

const tsc =
  [join(import.meta.dir, "../../../node_modules/.bin/tsc"), join(process.cwd(), "node_modules/.bin/tsc")].find(existsSync) ?? "tsc"

function run(cmd: string[]): { code: number; out: string } {
  const r = Bun.spawnSync(cmd, { cwd: import.meta.dir })
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }
}

test("tsconfig.relay.json resolves modules like Node and bans syntax that needs a transform", () => {
  const shown = run([tsc, "--showConfig", "-p", "tsconfig.relay.json"])
  expect(shown.code).toBe(0)
  const options = JSON.parse(shown.out).compilerOptions
  expect(options.module).toBe("nodenext")
  expect(options.erasableSyntaxOnly).toBe(true)
})

test("the package type-checks under its own tsconfig", () => {
  const checked = run([tsc, "-p", "tsconfig.relay.json"])
  expect(checked.out).toBe("")
  expect(checked.code).toBe(0)
})

test("the sources are erasable and resolve under nodenext whatever the tsconfig says", () => {
  const checked = run([
    tsc,
    "--ignoreConfig",
    "--noEmit",
    "--strict",
    "--target",
    "esnext",
    "--module",
    "nodenext",
    "--erasableSyntaxOnly",
    "--allowImportingTsExtensions",
    "--verbatimModuleSyntax",
    "main.ts"
  ])
  expect(checked.out).toBe("")
  expect(checked.code).toBe(0)
})

test("bun runs the package and the status is a string", () => {
  const ran = run([process.execPath, "main.ts"])
  expect(ran.code).toBe(0)
  expect(JSON.parse(ran.out)).toEqual({ log: ["w1 ran job_1", "w1 ran job_2"], status: "done" })
})

test("JobStatus is a plain object of strings", () => {
  expect(JobStatus).toEqual({ Queued: "queued", Running: "running", Done: "done" })
})
