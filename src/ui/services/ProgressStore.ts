import { Progress, ProgressStorageError, type LessonId, toggle } from "#domain/Progress"
import { Context, Effect, Layer, Option } from "effect"
import { KeyValueStore } from "effect/persistence"

const KEY = "course/progress"

export class ProgressStore extends Context.Service<ProgressStore, {
  readonly get: Effect.Effect<Progress, ProgressStorageError>
  readonly toggle: (id: LessonId) => Effect.Effect<Progress, ProgressStorageError>
}>()("course/ProgressStore") {
  static readonly layer = Layer.effect(
    ProgressStore,
    Effect.gen(function*() {
      const store = KeyValueStore.toSchemaStore(yield* KeyValueStore.KeyValueStore, Progress)
      const fail = (e: { readonly message: string }) => new ProgressStorageError({ reason: e.message })
      const get = store.get(KEY).pipe(
        Effect.map(Option.getOrElse((): Progress => [])),
        Effect.mapError(fail)
      )
      return ProgressStore.of({
        get,
        toggle: (id) =>
          get.pipe(
            Effect.map((done) => toggle(done, id)),
            Effect.tap((next) => store.set(KEY, next).pipe(Effect.mapError(fail)))
          )
      })
    })
  )
}
