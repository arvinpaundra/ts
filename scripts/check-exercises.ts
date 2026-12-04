import { $ } from "bun"
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const exercises = join(root, "src/exercises")
const work = join(root, `.check/starters-${process.pid}`)
const only = process.argv.slice(2)
rmSync(work, { recursive: true, force: true })

let bad = 0
for (const id of readdirSync(exercises, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const dir = join(exercises, id)
  if (!existsSync(join(dir, "main.starter.ts")) || (only.length > 0 && !only.includes(id))) continue
  const out = join(work, id)
  mkdirSync(out, { recursive: true })
  cpSync(dir, out, { recursive: true })
  for (const f of readdirSync(out).filter((f) => f.includes(".starter."))) {
    renameSync(join(out, f), join(out, f.replace(".starter.", ".")))
  }
  cpSync(join(exercises, "tsconfig.json"), join(out, "tsconfig.json"))
  const types = await $`${join(root, "node_modules/.bin/tsc")} -p ${out}`.cwd(out).nothrow().quiet()
  const tests = await $`bun test ${out}`.cwd(out).nothrow().quiet()
  const fails = types.exitCode !== 0 || tests.exitCode !== 0
  console.log(`${fails ? "ok  " : "FAIL"} ${id}: starter ${types.exitCode !== 0 ? "has type errors" : "type-checks"}, tests ${tests.exitCode !== 0 ? "fail" : "pass"}`)
  if (!fails) bad++
}
rmSync(work, { recursive: true, force: true })
if (bad > 0) {
  console.error(`${bad} starter(s) already pass: the exercise has nothing to do`)
  process.exit(1)
}
