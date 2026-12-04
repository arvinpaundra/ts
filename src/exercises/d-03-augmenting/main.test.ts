import { expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import "./main.ts"

const tsc =
  [join(import.meta.dir, "../../../node_modules/.bin/tsc"), join(process.cwd(), "node_modules/.bin/tsc")].find(existsSync) ?? "tsc"

test("the augmentation type-checks usage.ts and rejects misuse", () => {
  const r = Bun.spawnSync(
    [tsc, "--noEmit", "--strict", "--target", "esnext", "--module", "esnext", "--moduleResolution", "bundler",
      "--verbatimModuleSyntax", "--allowImportingTsExtensions", "--skipLibCheck", "--ignoreConfig", "--types", "bun",
      "main.ts", "usage.ts"],
    { cwd: import.meta.dir }
  )
  expect(r.stdout.toString() + r.stderr.toString()).toBe("")
  expect(r.exitCode).toBe(0)
})

test("passes for well-formed ids", () => {
  expect("job_a1b2c3").toBeValidJobId()
  expect("job_0123456789").toBeValidJobId()
})

test("fails for anything else, with a message", () => {
  expect(() => expect("JOB_A1B2C3").toBeValidJobId()).toThrow("to be a valid job id")
  expect(() => expect("job_abc").toBeValidJobId()).toThrow("to be a valid job id")
  expect(() => expect("job_ab-cdef").toBeValidJobId()).toThrow("to be a valid job id")
  expect(() => expect(42).toBeValidJobId()).toThrow("to be a valid job id")
  expect(() => expect(undefined).toBeValidJobId()).toThrow("to be a valid job id")
})

test("works with .not and says why", () => {
  expect("nope").not.toBeValidJobId()
  expect(() => expect("job_a1b2c3").not.toBeValidJobId()).toThrow("not to be a valid job id")
})

test("works as an asymmetric matcher", () => {
  expect({ id: "job_a1b2c3", n: 1 }).toEqual({ id: expect.toBeValidJobId(), n: 1 })
  expect(() => expect({ id: "bad" }).toEqual({ id: expect.toBeValidJobId() })).toThrow()
})
