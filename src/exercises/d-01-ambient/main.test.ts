import { afterEach, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { banner, readLevel, readPort } from "./main.ts"

const tsc =
  [join(import.meta.dir, "../../../node_modules/.bin/tsc"), join(process.cwd(), "node_modules/.bin/tsc")].find(existsSync) ?? "tsc"

function check(files: string[]): { code: number; out: string } {
  const r = Bun.spawnSync(
    [tsc, "--noEmit", "--strict", "--target", "esnext", "--module", "esnext", "--moduleResolution", "bundler",
      "--verbatimModuleSyntax", "--allowImportingTsExtensions", "--skipLibCheck", "--ignoreConfig", "--types", "bun", ...files],
    { cwd: import.meta.dir }
  )
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }
}

const g = globalThis as Record<string, unknown>
afterEach(() => {
  delete g.__RELAY_VERSION__
  delete g.__BUILD_TIME__
  delete process.env.RELAY_LOG
  delete process.env.RELAY_PORT
})

test("globals.d.ts makes main.ts and misuse.ts type-check", () => {
  const r = check(["globals.d.ts", "main.ts", "misuse.ts"])
  expect(r.out).toBe("")
  expect(r.code).toBe(0)
})

test("banner reads the injected constants", () => {
  g.__RELAY_VERSION__ = "1.4.0"
  g.__BUILD_TIME__ = "2026-03-01T09:00:00Z"
  expect(banner()).toBe("relay 1.4.0 (built 2026-03-01T09:00:00Z)")
})

test("readLevel defaults to info and reads RELAY_LOG", () => {
  expect(readLevel()).toBe("info")
  process.env.RELAY_LOG = "debug"
  expect(readLevel()).toBe("debug")
})

test("readPort defaults to 8080 and reads RELAY_PORT", () => {
  expect(readPort()).toBe(8080)
  process.env.RELAY_PORT = "9000"
  expect(readPort()).toBe(9000)
})
