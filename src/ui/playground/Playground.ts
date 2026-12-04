import { Effect, Layer, Queue, Schema, Stream } from "effect"
import { Command, Component, Mount, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Panel } from "../components/Panel.ts"
import { Compiler } from "./Compiler.ts"
import { Emitted, fileUri, Problem, RunResult } from "./domain.ts"
import { Monaco } from "./Monaco.ts"
import { Sandbox } from "./Sandbox.ts"

export const PlaygroundProps = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  file: Schema.String,
  code: Schema.String,
  tests: Schema.NullOr(Schema.String)
})

export const Tab = Schema.Literals(["problems", "output", "tests", "js", "dts"])
export type Tab = typeof Tab.Type

export const PlaygroundModel = Schema.Struct({
  code: Schema.String,
  tab: Tab,
  problems: Schema.Array(Problem),
  run: Schema.NullOr(RunResult),
  emitted: Schema.NullOr(Emitted),
  running: Schema.Boolean
})
export type PlaygroundModel = typeof PlaygroundModel.Type

export const PlaygroundMessage = UiSchema.TaggedEnum({
  ChangedCode: { code: Schema.String },
  ChangedProblems: { problems: Schema.Array(Problem) },
  RequestedRun: {},
  PickedTab: { tab: Tab },
  ClickedReset: {},
  CompletedRunCode: { result: RunResult },
  SucceededEmitOutput: { emitted: Emitted },
  FailedEmitOutput: { reason: Schema.String }
})

const EditorEvent = Schema.Union([
  Schema.TaggedStruct("Edited", { code: Schema.String }),
  Schema.TaggedStruct("Diagnosed", { problems: Schema.Array(Problem) }),
  Schema.TaggedStruct("PressedRun", {})
])
type EditorEvent = typeof EditorEvent.Type

export const AttachEditor = Mount.makeStream(
  "AttachEditor",
  { args: { id: Schema.String, code: Schema.String, tests: Schema.NullOr(Schema.String) } },
  (node: HTMLElement, { id, code, tests }, changes) =>
    Stream.callback<EditorEvent, never, Monaco>(Effect.fnUntraced(function*(queue) {
      const monaco = yield* Monaco
      const uri = (f: "main.ts" | "tests.ts") => monaco.Uri.parse(fileUri(id, f))
      const main = yield* Effect.acquireRelease(
        Effect.sync(() => monaco.editor.createModel(code, "typescript", uri("main.ts"))),
        (m) => Effect.sync(() => m.dispose())
      )
      const testsModel = tests === null ? null : yield* Effect.acquireRelease(
          Effect.sync(() => monaco.editor.createModel(tests, "typescript", uri("tests.ts"))),
          (m) => Effect.sync(() => m.dispose())
        )
      const editor = yield* Effect.acquireRelease(
        Effect.sync(() =>
          monaco.editor.create(node, {
            model: main,
            theme: "course-dark",
            fontFamily: "JetBrains Mono Variable, JetBrains Mono, monospace",
            fontSize: 13,
            fontLigatures: false,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            padding: { top: 12, bottom: 12 }
          })
        ),
        (e) => Effect.sync(() => e.dispose())
      )
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => Queue.offerUnsafe(queue, { _tag: "PressedRun" }))
      const sub1 = main.onDidChangeContent(() => {
        Queue.offerUnsafe(queue, { _tag: "Edited", code: main.getValue() })
        testsModel?.setValue(testsModel.getValue())
      })
      const sub2 = monaco.editor.onDidChangeMarkers((uris) => {
        const ours = [uri("main.ts").toString(), uri("tests.ts").toString()]
        if (!uris.some((u) => ours.includes(u.toString()))) return
        const problems = monaco.editor.getModelMarkers({}).filter((m) => ours.includes(m.resource.toString())).map((m): Problem => ({
          file: m.resource.toString().endsWith("tests.ts") ? "tests.ts" : "main.ts",
          line: m.startLineNumber,
          column: m.startColumn,
          message: typeof m.message === "string" ? m.message : String(m.message),
          severity: m.severity === monaco.MarkerSeverity.Error ? "error" : "warning"
        }))
        Queue.offerUnsafe(queue, { _tag: "Diagnosed", problems })
      })
      yield* Effect.addFinalizer(() => Effect.sync(() => (sub1.dispose(), sub2.dispose())))
      yield* Stream.runForEach(changes, (args) =>
        Effect.sync(() => {
          if (main.getValue() !== args.code) main.setValue(args.code)
        })).pipe(Effect.forkScoped)
    }))
)

export class RunCode extends Command.Service<RunCode>()("course/playground/RunCode", {
  args: { id: Schema.String, withTests: Schema.Boolean },
  success: PlaygroundMessage,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const compiler = yield* Compiler
      const sandbox = yield* Sandbox
      return ({ id, withTests }) =>
        Effect.gen(function*() {
          const main = yield* compiler.emit(id, "main.ts")
          const tests = withTests ? (yield* compiler.emit(id, "tests.ts")).js : null
          return yield* sandbox.run({ main: main.js, tests })
        }).pipe(
          Effect.catchTag("CompileError", (e) => Effect.succeed<RunResult>({ logs: [], tests: [], error: e.reason })),
          Effect.map((result) => PlaygroundMessage.CompletedRunCode({ result }))
        )
    })
  )
}

export class EmitOutput extends Command.Service<EmitOutput>()("course/playground/EmitOutput", {
  args: { id: Schema.String },
  success: PlaygroundMessage,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const compiler = yield* Compiler
      return ({ id }) =>
        compiler.emit(id, "main.ts").pipe(
          Effect.match({
            onSuccess: (emitted) => PlaygroundMessage.SucceededEmitOutput({ emitted }),
            onFailure: (e) => PlaygroundMessage.FailedEmitOutput({ reason: e.reason })
          })
        )
    })
  )
}

const TAB_LABELS: Record<Tab, string> = { problems: "Problems", output: "Output", tests: "Tests", js: ".js", dts: ".d.ts" }

export const errorCount = (problems: ReadonlyArray<Problem>) => problems.filter((p) => p.severity === "error").length

export const PlaygroundNoDeps = Html.component({
  name: "Playground",
  props: PlaygroundProps,
  model: PlaygroundModel,
  message: PlaygroundMessage
}).make({
  init: ($) => ({ code: $.props.code, tab: "problems", problems: [], run: null, emitted: null, running: false }),
  update: {
    ChangedCode: ($, { code }) => $.evolve({ code, emitted: null }),
    ChangedProblems: ($, { problems }) => $.evolve({ problems }),
    RequestedRun: ($) =>
      $.evolve({ running: true, tab: $.props.tests === null ? "output" : "tests" })
        .run(RunCode.make({ id: $.props.id, withTests: $.props.tests !== null })),
    PickedTab: ($, { tab }) =>
      (tab === "js" || tab === "dts") && $.model.emitted === null
        ? $.evolve({ tab }).run(EmitOutput.make({ id: $.props.id }))
        : $.evolve({ tab }),
    ClickedReset: ($) => $.evolve({ code: $.props.code, run: null, emitted: null }),
    CompletedRunCode: ($, { result }) => $.evolve({ running: false, run: result }),
    SucceededEmitOutput: ($, { emitted }) => $.evolve({ emitted }),
    FailedEmitOutput: ($, { reason }) => $.evolve({ emitted: { js: `// emit failed: ${reason}`, dts: "" } })
  },
  view: (h, model) => {
    const { id, title, file, tests } = h.props
    const errors = errorCount(model.problems)
    const tabs: ReadonlyArray<Tab> = tests === null ? ["problems", "output", "js", "dts"] : ["problems", "tests", "output", "js", "dts"]
    const badge = (tab: Tab) =>
      tab === "problems" && model.problems.length > 0 ? ` ${model.problems.length}`
      : tab === "tests" && model.run !== null && model.run.tests.length > 0
      ? ` ${model.run.tests.filter((t) => t.ok).length}/${model.run.tests.length}`
      : ""

    return Panel(h, { title, file }).class("pg").children(
      h.div.class("pg-toolbar").children(
        h.button.class("ui-button pg-run").attr("aria-label", "Run (Cmd or Ctrl + Enter)")
          .on("click", PlaygroundMessage.RequestedRun()).children(model.running ? "Running…" : "▶ Run"),
        h.button.class("ui-button").on("click", PlaygroundMessage.ClickedReset())
          .disabled(model.code === h.props.code).children("Reset"),
        h.span.class(errors > 0 ? "pg-status pg-bad" : "pg-status pg-ok").attr("role", "status").children(
          errors > 0 ? `● ${errors} type error${errors === 1 ? "" : "s"}` : "● type-checks"
        ),
        h.kbd.children("⌘↵")
      ),
      h.div.class("pg-editor").onMount(
        AttachEditor({ id, code: model.code, tests }).pipe(
          Mount.map((e) =>
            e._tag === "Edited" ? PlaygroundMessage.ChangedCode({ code: e.code })
            : e._tag === "Diagnosed" ? PlaygroundMessage.ChangedProblems({ problems: e.problems })
            : PlaygroundMessage.RequestedRun()
          )
        )
      ),
      h.div.class("pg-tabs").attr("role", "tablist").children(
        ...tabs.map((tab) =>
          h.button.key(tab).class("pg-tab").attr("role", "tab").attr("aria-selected", `${model.tab === tab}`)
            .on("click", PlaygroundMessage.PickedTab({ tab })).children(TAB_LABELS[tab] + badge(tab))
        )
      ),
      h.div.class("pg-pane").attr("role", "tabpanel").children(TabPanel(h, model))
    )
  }
})

const TabPanel = (h: Html.H<typeof PlaygroundMessage.Type>, model: PlaygroundModel) => {
  switch (model.tab) {
    case "problems":
      return model.problems.length === 0
        ? h.p.class("pg-empty").children("No problems. Hover any name in the editor to see its type.")
        : h.ul.class("pg-list").children(
          ...model.problems.map((p, i) =>
            h.li.key(String(i)).class(p.severity === "error" ? "pg-err" : "pg-warn").children(
              h.span.class("pg-loc").children(`${p.file}:${p.line}:${p.column}`), " ", p.message
            )
          )
        )
    case "output":
      return model.run === null
        ? h.p.class("pg-empty").children("Press Run to execute main.ts.")
        : h.pre.class("pg-out").children(
          ...model.run.logs.map((l, i) => h.div.key(String(i)).class(l.level === "error" ? "pg-err" : "").children(l.text)),
          model.run.error === null ? null : h.div.class("pg-err").children(model.run.error),
          model.run.logs.length === 0 && model.run.error === null ? h.div.class("pg-empty").children("(no output)") : null
        )
    case "tests":
      return model.run === null
        ? h.p.class("pg-empty").children("Press Run to check your code against the tests.")
        : h.ul.class("pg-list").children(
          ...model.run.tests.map((t) =>
            h.li.key(t.name).class(t.ok ? "pg-pass" : "pg-err").children(
              t.ok ? "✓ " : "✗ ", t.name, t.message === null ? null : h.span.class("pg-loc").children(` — ${t.message}`)
            )
          ),
          model.run.error === null ? null : h.li.class("pg-err").children(model.run.error)
        )
    case "js":
    case "dts":
      return model.emitted === null
        ? h.p.class("pg-empty").children("Compiling…")
        : h.pre.class("pg-out").children(model.tab === "js" ? model.emitted.js : model.emitted.dts || "// nothing exported")
  }
}

export const Playground = PlaygroundNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(RunCode.layer, EmitOutput.layer).pipe(
      Layer.provide(Layer.mergeAll(Compiler.layer, Sandbox.layer)),
      Layer.provideMerge(Monaco.layer)
    )
  )
)
