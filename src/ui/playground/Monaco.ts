import { Context, Effect, Layer } from "effect"

export class Monaco extends Context.Service<Monaco, typeof import("monaco-editor")>()("course/playground/Monaco") {
  static readonly layer = Layer.effect(
    Monaco,
    Effect.promise(() => import("./monaco-setup.ts")).pipe(Effect.map((m) => m.monaco))
  )
}
