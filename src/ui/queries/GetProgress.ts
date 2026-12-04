import { Progress, ProgressStorageError, ProgressTag } from "#domain/Progress"
import { Query } from "effect/ui"
import { Effect } from "effect"
import { ProgressStore } from "../services/ProgressStore.ts"

export class GetProgress extends Query.Service<GetProgress>()("course/GetProgress", {
  success: Progress,
  error: ProgressStorageError,
  staleTime: "Infinity",
  tags: [ProgressTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const store = yield* ProgressStore
      return () => store.get
    })
  )
}
