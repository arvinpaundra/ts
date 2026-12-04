import { afterAll, beforeAll, expect, test } from "bun:test"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

const tsc =
  [join(import.meta.dir, "../../../node_modules/.bin/tsc"), join(process.cwd(), "node_modules/.bin/tsc")].find(existsSync) ?? "tsc"

const pkgDir = mkdtempSync(join(tmpdir(), "relay-pkg-"))
const consumer = join(pkgDir, "consumer")
let build = { code: -1, out: "" }

function run(cmd: string[], cwd: string, env: Record<string, string | undefined> = process.env): { code: number; out: string } {
  const r = Bun.spawnSync(cmd, { cwd, env })
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }
}

function readPackage(): { files?: string[]; main?: string; types?: string; exports?: Record<string, unknown>; scripts?: Record<string, string> } {
  return JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"))
}

beforeAll(() => {
  for (const f of ["main.ts", "errors.ts", "package.json", "tsconfig.build.json"]) {
    cpSync(join(import.meta.dir, f), join(pkgDir, f))
  }
  mkdirSync(join(pkgDir, "bin"))
  symlinkSync(tsc, join(pkgDir, "bin/tsc"))
  build = run([process.execPath, "run", "build"], pkgDir, { ...process.env, PATH: `${join(pkgDir, "bin")}:${process.env.PATH}` })

  mkdirSync(join(consumer, "node_modules/@relay"), { recursive: true })
  symlinkSync(pkgDir, join(consumer, "node_modules/@relay/client"))
  writeFileSync(join(consumer, "package.json"), '{ "type": "module" }')
  writeFileSync(
    join(consumer, "use.ts"),
    `import { createClient, RelayError, type Job } from "@relay/client"
import { RelayError as SameError } from "@relay/client/errors"

export const client = createClient({
  baseUrl: "https://relay.example.com",
  token: "t",
  fetch: async () => ({ ok: true, status: 200, json: async () => ({ id: "job_1", kind: "email.send" }) })
})
export const job: Promise<Job> = client.enqueue("email.send", { to: "ops@example.com" })
export const error: RelayError = new SameError("x", 500)

// @ts-expect-error: token is required
createClient({ baseUrl: "https://relay.example.com", fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) })
// @ts-expect-error: the error status is a number
export const status: string = error.status
`
  )
  writeFileSync(
    join(consumer, "run.ts"),
    `import { createClient, RelayError } from "@relay/client"
import { RelayError as SameError } from "@relay/client/errors"

const ok = createClient({ baseUrl: "https://r", token: "t", fetch: async () => ({ ok: true, status: 200, json: async () => ({ id: "job_1", kind: "email.send" }) }) })
const down = createClient({ baseUrl: "https://r", token: "t", fetch: async () => ({ ok: false, status: 503, json: async () => ({}) }) })
const job = await ok.enqueue("email.send", {})
const failure = await down.get("job_1").catch((e: unknown) => e)
console.log(JSON.stringify({ job, sameClass: RelayError === SameError, isRelayError: failure instanceof SameError }))
`
  )
})

afterAll(() => rmSync(pkgDir, { recursive: true, force: true }))

test("the package builds: JavaScript with bun, declarations with tsc", () => {
  expect(build.out).not.toContain("error TS")
  expect(build.code).toBe(0)
  expect(existsSync(join(pkgDir, "dist/main.js"))).toBe(true)
  expect(existsSync(join(pkgDir, "dist/types/main.d.ts"))).toBe(true)
})

test("declaration maps are emitted next to the declarations", () => {
  expect(existsSync(join(pkgDir, "dist/types/main.d.ts.map"))).toBe(true)
})

test("every exports entry puts `types` before the runtime conditions", () => {
  const exportsMap = readPackage().exports
  expect(exportsMap).toBeDefined()
  for (const [subpath, entry] of Object.entries(exportsMap ?? {})) {
    if (typeof entry !== "object" || entry === null) {
      throw new Error(`"${subpath}" is a bare string: add a conditions object with a "types" entry`)
    }
    expect(Object.keys(entry)[0]).toBe("types")
  }
})

test("every file named by `exports`, `main` and `types` exists after the build", () => {
  const pkg = readPackage()
  const targets: string[] = []
  for (const entry of Object.values(pkg.exports ?? {})) {
    if (typeof entry === "object" && entry !== null) {
      for (const target of Object.values(entry)) if (typeof target === "string") targets.push(target)
    }
  }
  if (pkg.main !== undefined) targets.push(pkg.main)
  if (pkg.types !== undefined) targets.push(pkg.types)
  expect(targets.length).toBeGreaterThanOrEqual(5)
  for (const t of targets) expect([t, existsSync(join(pkgDir, t))]).toEqual([t, true])
})

test("`files` publishes dist only", () => {
  expect(readPackage().files).toEqual(["dist"])
})

test("a consumer type-checks against the package with bundler and nodenext resolution", () => {
  for (const mode of [["--module", "esnext", "--moduleResolution", "bundler"], ["--module", "nodenext"]]) {
    const r = run([tsc, "--noEmit", "--strict", "--target", "esnext", ...mode, "--ignoreConfig", "use.ts"], consumer)
    expect(r.out).toBe("")
    expect(r.code).toBe(0)
  }
})

test("the built JavaScript runs, and RelayError is one class across entry points", () => {
  const r = run([process.execPath, "run.ts"], consumer)
  expect(r.code).toBe(0)
  expect(JSON.parse(r.out)).toEqual({ job: { id: "job_1", kind: "email.send" }, sameClass: true, isRelayError: true })
})
