import * as monaco from "monaco-editor"
import EditorWorker from "monaco-editor/editor/editor.worker?worker"
import TsWorker from "monaco-editor/language/typescript/ts.worker?worker"
import testShimTypes from "./test-shim.d.ts?raw"

self.MonacoEnvironment = {
  getWorker: (_id, label) => (label === "typescript" || label === "javascript" ? new TsWorker() : new EditorWorker())
}

const ts = monaco.typescript
ts.typescriptDefaults.setCompilerOptions({
  strict: true,
  exactOptionalPropertyTypes: true,
  noUncheckedIndexedAccess: true,
  noImplicitOverride: true,
  verbatimModuleSyntax: true,
  noFallthroughCasesInSwitch: true,
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.NodeJs,
  allowImportingTsExtensions: true,
  declaration: true,
  noEmit: false,
})
ts.typescriptDefaults.setEagerModelSync(true)
ts.typescriptDefaults.addExtraLib(testShimTypes, "file:///node_modules/@types/bun-test-shim/index.d.ts")

monaco.editor.defineTheme("course-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "7f848e", fontStyle: "italic" },
    { token: "keyword", foreground: "c678dd" },
    { token: "string", foreground: "98c379" },
    { token: "number", foreground: "d19a66" },
    { token: "type", foreground: "e5c07b" },
    { token: "type.identifier", foreground: "e5c07b" },
    { token: "identifier", foreground: "e06c75" },
    { token: "delimiter", foreground: "abb2bf" }
  ],
  colors: {
    "editor.background": "#09090b",
    "editor.lineHighlightBackground": "#18181b",
    "editorLineNumber.foreground": "#52525c",
    "editorLineNumber.activeForeground": "#d4d4d8",
    "editorCursor.foreground": "#fafafa",
    "editor.selectionBackground": "#3f3f46",
    "editorWidget.background": "#18181b",
    "editorWidget.border": "#27272a",
    "editorHoverWidget.background": "#18181b",
    "editorHoverWidget.border": "#27272a"
  }
})

export { monaco }
