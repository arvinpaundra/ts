import { $ } from "bun"
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const dirs = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["m1"]
const work = join(root, `.check/snippets-${process.pid}`)
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })
cpSync(join(root, "src/exercises/tsconfig.json"), join(work, "tsconfig.json"))

let n = 0
for (const arg of dirs) {
  const [d, only] = arg.endsWith(".mdx") ? [arg.slice(0, arg.lastIndexOf("/")), arg.slice(arg.lastIndexOf("/") + 1)] : [arg, undefined]
  const folder = join(root, "src/content/docs", d)
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".mdx") && (only === undefined || f === only))) {
    const text = readFileSync(join(folder, file), "utf8")
    for (const [i, m] of [...text.matchAll(/^```ts(?: [^\n]*)?\n([\s\S]*?)^```/gm)].entries()) {
      writeFileSync(join(work, `${d}__${file.replace(".mdx", "")}__${i + 1}.ts`), m[1]!)
      n++
    }
  }
}
const r = await $`${join(root, "node_modules/.bin/tsc")} -p ${work}`.cwd(work).nothrow().quiet()
console.log(r.stdout.toString() || `${n} snippets compile`)
rmSync(work, { recursive: true, force: true })
process.exit(r.exitCode)
