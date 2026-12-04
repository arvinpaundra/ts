import { expect, test } from "bun:test"
import { createHmac } from "node:crypto"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { insertStatement, isAuthentic, signBody, verifyAsync } from "./main.ts"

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

const secret = "whsec_test"
const body = '{"id":"job_1"}'
const hex = createHmac("sha256", secret).update(body).digest("hex")

test("the declarations make main.ts and misuse.ts type-check", () => {
  const r = check(["legacy-sig.d.ts", "sql.d.ts", "main.ts", "misuse.ts"])
  expect(r.out).toBe("")
  expect(r.code).toBe(0)
})

test("signBody uses the options bag", () => {
  expect(signBody(secret, body)).toBe(createHmac("sha256", secret).update(body).digest("base64"))
})

test("isAuthentic accepts a good header and rejects a bad one", () => {
  expect(isAuthentic(secret, { header: `t=1700000000,v1=${hex}`, body })).toBe(true)
  expect(isAuthentic(secret, { header: `t=1700000000,v1=sha256=${hex.replace(/.$/, "0")}`, body })).toBe(false)
  expect(isAuthentic(secret, { header: "garbage", body })).toBe(false)
})

test("verifyAsync wraps the callback form", async () => {
  expect(await verifyAsync(secret, body, `sha256=${hex}`)).toBe(true)
  expect(await verifyAsync(secret, body, `sha256=${"0".repeat(64)}`)).toBe(false)
})

test("the .sql import is the file's text", () => {
  expect(insertStatement).toBe("INSERT INTO jobs (id, kind, payload) VALUES ($id, $kind, $payload)")
})
