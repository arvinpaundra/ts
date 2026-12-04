import { Context, Effect, Layer } from "effect"
import { CompileError, type Emitted, fileUri, type PlaygroundFile } from "./domain.ts"
import { Monaco } from "./Monaco.ts"

export class Compiler extends Context.Service<Compiler, {
  readonly emit: (id: string, file: PlaygroundFile) => Effect.Effect<Emitted, CompileError>
}>()("course/playground/Compiler") {
  static readonly layer = Layer.effect(
    Compiler,
    Effect.gen(function*() {
      const monaco = yield* Monaco
      const emit = Effect.fn("Compiler.emit")(function*(id: string, file: PlaygroundFile) {
        const uri = monaco.Uri.parse(fileUri(id, file))
        const output = yield* Effect.tryPromise({
          try: async () => {
            const getWorker = await monaco.typescript.getTypeScriptWorker()
            const worker = await getWorker(uri)
            return worker.getEmitOutput(uri.toString())
          },
          catch: (e) => new CompileError({ reason: String(e) })
        })
        const text = (ext: string) => output.outputFiles.find((f) => f.name.endsWith(ext))?.text ?? ""
        return { js: text(".js"), dts: text(".d.ts") }
      })
      return Compiler.of({ emit })
    })
  )
}
