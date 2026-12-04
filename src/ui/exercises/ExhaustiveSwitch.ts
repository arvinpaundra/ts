import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Schema } from "effect"
import { Panel } from "../components/Panel.ts"

export const EventTag = Schema.Literals(["JobQueued", "JobStarted", "JobFailed", "JobSucceeded"])
export type EventTag = typeof EventTag.Type
const TAGS = EventTag.literals

export const ExhaustiveSwitchModel = Schema.Struct({
  handled: Schema.Array(EventTag)
})

export const ExhaustiveSwitchMessage = UiSchema.TaggedEnum({
  ToggledCase: { tag: EventTag }
})

export const missing = (handled: ReadonlyArray<EventTag>): ReadonlyArray<EventTag> =>
  TAGS.filter((t) => !handled.includes(t))

type H = Html.H<typeof ExhaustiveSwitchMessage.Type>

const caseLine = (h: H, tag: EventTag, on: boolean) =>
  h.div.class(on ? "ex-line" : "ex-line ex-off").children(
    on ? `  case "${tag}": return …` : `  // case "${tag}"`
  )

export const ExhaustiveSwitch = Html.component({
  name: "ExhaustiveSwitch",
  model: ExhaustiveSwitchModel,
  message: ExhaustiveSwitchMessage
}).make({
  init: () => ({ handled: ["JobQueued", "JobStarted"] as const }),
  update: {
    ToggledCase: ($, { tag }) =>
      $.evolve({
        handled: (hs) => (hs.includes(tag) ? hs.filter((t) => t !== tag) : [...hs, tag])
      })
  },
  view: (h, model) => {
    const left = missing(model.handled)
    return Panel(h, { title: "Exercise · make the switch exhaustive", file: "relay/events.ts" }).children(
      h.div.class("ex-toggles").children(
        ...TAGS.map((tag) =>
          h.button
            .class("ex-toggle")
            .attr("aria-pressed", `${model.handled.includes(tag)}`)
            .on("click", ExhaustiveSwitchMessage.ToggledCase({ tag }))
            .children(tag)
        )
      ),
      h.pre.class("ex-code").children(
        h.div.class("ex-line").children("switch (event._tag) {"),
        ...TAGS.map((tag) => caseLine(h, tag, model.handled.includes(tag))),
        h.div.class(left.length === 0 ? "ex-line" : "ex-line ex-err").children(
          "  default: return absurd(event)"
        ),
        h.div.class("ex-line").children("}")
      ),
      left.length === 0
        ? h.div.class("ex-result ex-ok").children(
          h.span.class("ex-dot").children("●"),
          " A · compiles — every tag handled, ",
          h.code.children("event"),
          " is ",
          h.code.children("never"),
          " in default"
        )
        : h.div.class("ex-result ex-bad").children(
          h.span.class("ex-dot").children("●"),
          " E · ts(2345): Argument of type ",
          h.code.children(left.map((t) => `{ _tag: "${t}" }`).join(" | ")),
          " is not assignable to parameter of type ",
          h.code.children("never")
        )
    )
  }
})
