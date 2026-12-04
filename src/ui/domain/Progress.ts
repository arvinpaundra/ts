import { Query } from "effect/ui"
import { Schema } from "effect"

export const LessonId = Schema.String
export type LessonId = typeof LessonId.Type

export const Lesson = Schema.Struct({ id: LessonId, title: Schema.String, href: Schema.String })
export type Lesson = typeof Lesson.Type

export const Progress = Schema.Array(LessonId)
export type Progress = typeof Progress.Type

export const toggle = (done: Progress, id: LessonId): Progress =>
  done.includes(id) ? done.filter((d) => d !== id) : [...done, id]

export class ProgressStorageError extends Schema.TaggedError<ProgressStorageError>()(
  "ProgressStorageError",
  { reason: Schema.String }
) {}

export const ProgressTag = Query.Tag("progress")
