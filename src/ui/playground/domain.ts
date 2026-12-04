import { Schema } from "effect"

export const PlaygroundFile = Schema.Literals(["main.ts", "tests.ts"])
export type PlaygroundFile = typeof PlaygroundFile.Type

export const Problem = Schema.Struct({
  file: PlaygroundFile,
  line: Schema.Number,
  column: Schema.Number,
  message: Schema.String,
  severity: Schema.Literals(["error", "warning"])
})
export type Problem = typeof Problem.Type

export const LogLine = Schema.Struct({ level: Schema.Literals(["log", "error"]), text: Schema.String })
export type LogLine = typeof LogLine.Type

export const TestResult = Schema.Struct({ name: Schema.String, ok: Schema.Boolean, message: Schema.NullOr(Schema.String) })
export type TestResult = typeof TestResult.Type

export const RunResult = Schema.Struct({
  logs: Schema.Array(LogLine),
  tests: Schema.Array(TestResult),
  error: Schema.NullOr(Schema.String)
})
export type RunResult = typeof RunResult.Type

export const Emitted = Schema.Struct({ js: Schema.String, dts: Schema.String })
export type Emitted = typeof Emitted.Type

export class CompileError extends Schema.TaggedError<CompileError>()("CompileError", { reason: Schema.String }) {}

export const fileUri = (id: string, file: PlaygroundFile) => `file:///playground/${id}/${file}`
