import { Lesson, LessonId, ProgressTag } from "#domain/Progress"
import { GetProgress } from "#queries/GetProgress"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ProgressStore } from "../services/ProgressStore.ts"
import { Panel } from "./Panel.ts"

export const ModuleProgressProps = Schema.Struct({
  module: Schema.String,
  lessons: Schema.Array(Lesson),
  current: Schema.NullOr(LessonId)
})

export const ModuleProgressModel = Schema.Struct({ error: Schema.NullOr(Schema.String) })

export const ModuleProgressMessage = UiSchema.TaggedEnum({
  ClickedToggleDone: {},
  SucceededToggleLesson: {},
  FailedToggleLesson: { reason: Schema.String }
})

export class ToggleLesson extends Command.Service<ToggleLesson>()("course/ToggleLesson", {
  args: { id: LessonId },
  success: ModuleProgressMessage,
  mode: "queue",
  invalidates: () => [ProgressTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const store = yield* ProgressStore
      return ({ id }) =>
        store.toggle(id).pipe(
          Effect.match({
            onSuccess: () => ModuleProgressMessage.SucceededToggleLesson(),
            onFailure: (e) => ModuleProgressMessage.FailedToggleLesson({ reason: e.reason })
          })
        )
    })
  )
}

export const ModuleProgressNoDeps = Html.component({
  name: "ModuleProgress",
  props: ModuleProgressProps,
  model: ModuleProgressModel,
  message: ModuleProgressMessage,
  queries: { progress: { query: GetProgress, args: () => ({}) } }
}).make({
  init: () => ({ error: null }),
  update: {
    ClickedToggleDone: ($) =>
      $.props.current === null ? $.model : $.evolve({ error: null }).run(ToggleLesson.make({ id: $.props.current })),
    SucceededToggleLesson: ($) => $.model,
    FailedToggleLesson: ($, { reason }) => $.evolve({ error: reason })
  },
  view: (h, model) => {
    const { module, lessons, current } = h.props
    const done = AsyncResult.isSuccess(h.queries.progress) ? h.queries.progress.value : []
    const count = lessons.filter((l) => done.includes(l.id)).length
    return Panel(h, { title: module, file: `${count}/${lessons.length} done` }).children(
      h.div.class("mp-bar").attr("role", "progressbar")
        .attr("aria-valuemin", "0").attr("aria-valuemax", String(lessons.length)).attr("aria-valuenow", String(count))
        .children(h.span.class("mp-fill").attr("style", `width:${lessons.length === 0 ? 0 : (count / lessons.length) * 100}%`)),
      h.ol.class("mp-list").children(
        ...lessons.map((l) =>
          h.li.key(l.id).class(l.id === current ? "mp-item mp-current" : "mp-item").children(
            h.span.class(done.includes(l.id) ? "mp-mark mp-done" : "mp-mark").children(done.includes(l.id) ? "✓" : "○"),
            h.a.attr("href", l.href).children(l.title)
          )
        )
      ),
      current === null
        ? null
        : h.button.class("ui-button").on("click", ModuleProgressMessage.ClickedToggleDone()).children(
          done.includes(current) ? "Mark lesson not done" : "Mark lesson done"
        ),
      model.error === null ? null : h.p.class("mp-error").attr("role", "alert").children(`Couldn't save: ${model.error}`)
    )
  }
})

export const ModuleProgress = ModuleProgressNoDeps.pipe(
  Component.provide(Layer.mergeAll(GetProgress.layer, ToggleLesson.layer).pipe(Layer.provide(ProgressStore.layer)))
)
