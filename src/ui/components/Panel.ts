import type { Html } from "effect/ui/html"

export const Panel = <M>(h: Html.H<M>, options: { readonly title: string; readonly file?: string }) =>
  h.div.class("ui-panel-body").forward((body) =>
    h.section.class("ui-panel").children(
      h.header.class("ui-panel-head").children(
        h.span.class("ui-panel-title").children(options.title),
        options.file === undefined ? null : h.span.class("ui-panel-file").children(options.file)
      ),
      body
    )
  )
