import { Context, Effect, Layer, Schema } from "effect"
import { RunResult } from "./domain.ts"

const WORKER_SOURCE = String.raw`
const fmt = (v) => typeof v === "string" ? v : (() => { try { return JSON.stringify(v) } catch { return String(v) } })()
const logs = []
console.log = (...a) => logs.push({ level: "log", text: a.map(fmt).join(" ") })
console.info = console.log
console.warn = (...a) => logs.push({ level: "error", text: a.map(fmt).join(" ") })
console.error = console.warn
const tests = []
globalThis.__courseTests = tests
const shim = "export const test = (name, fn) => globalThis.__courseTests.push([name, fn]);\n" +
  // Like bun's toEqual: deep, key order ignored, undefined-valued keys ignored.
  "const eq = (a, b) => { if (Object.is(a, b)) return true; if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false; const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined); return ka.length === kb.length && ka.every((k) => eq(a[k], b[k])) };\n" +
  "const show = (v) => { try { return JSON.stringify(v) } catch { return String(v) } };\n" +
  "export const expect = (actual) => ({\n" +
  "  toBe: (e) => { if (!Object.is(actual, e)) throw new Error('expected ' + show(e) + ', got ' + show(actual)) },\n" +
  "  toEqual: (e) => { if (!eq(actual, e)) throw new Error('expected ' + show(e) + ', got ' + show(actual)) },\n" +
  "  toThrow: (m) => { try { actual() } catch (err) { if (m && !String(err && err.message).includes(m)) throw new Error('threw ' + show(err && err.message) + ', expected ' + show(m)); return } throw new Error('expected a throw') }\n" +
  "});\n"
const url = (src) => URL.createObjectURL(new Blob([src], { type: "text/javascript" }))
const shimUrl = url(shim)
const link = (src) => src.replaceAll('"bun:test"', JSON.stringify(shimUrl)).replaceAll("'bun:test'", JSON.stringify(shimUrl))
self.onmessage = async ({ data }) => {
  const results = []
  try {
    const mainUrl = url(link(data.main))
    await import(mainUrl)
    if (data.tests !== null) {
      await import(url(link(data.tests).replaceAll(/["']\.\/main(\.ts|\.js)?["']/g, JSON.stringify(mainUrl))))
      for (const [name, fn] of tests) {
        try { await fn(); results.push({ name, ok: true, message: null }) }
        catch (e) { results.push({ name, ok: false, message: String(e && e.message || e) }) }
      }
    }
    postMessage({ logs, tests: results, error: null })
  } catch (e) {
    postMessage({ logs, tests: results, error: String(e && e.stack || e) })
  }
}
`

const decode = Schema.decodeUnknownSync(RunResult)

export class Sandbox extends Context.Service<Sandbox, {
  readonly run: (code: { readonly main: string; readonly tests: string | null }) => Effect.Effect<RunResult>
}>()("course/playground/Sandbox") {
  static readonly layer = Layer.succeed(
    Sandbox,
    Sandbox.of({
      run: Effect.fn("Sandbox.run")(function*(code) {
        const worker = yield* Effect.acquireRelease(
          Effect.sync(() => {
            const src = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }))
            return new Worker(src, { type: "module" })
          }),
          (w) => Effect.sync(() => w.terminate())
        )
        const result = yield* Effect.callback<RunResult>((resume) => {
          worker.onmessage = (e) => resume(Effect.sync(() => decode(e.data)))
          worker.onerror = (e) => resume(Effect.succeed({ logs: [], tests: [], error: e.message }))
          worker.postMessage(code)
        })
        return result
      }, (effect) =>
        effect.pipe(
          Effect.scoped,
          Effect.timeoutOrElse({
            duration: "5 seconds",
            orElse: () => Effect.succeed<RunResult>({ logs: [], tests: [], error: "Timed out after 5s. Is there an infinite loop?" })
          })
        ))
    })
  )
}
