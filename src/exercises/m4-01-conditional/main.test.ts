import { expect, test } from "bun:test"
import { callHandler, valueOr } from "./main.ts"
import type { ElementOf, HandlerInput, Result, ResultError, ResultValue, Unwrap } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type JobFailed = { readonly _tag: "JobFailed"; readonly jobId: string; readonly reason: string }
type Parsed = Result<{ readonly source: string }, "InvalidJson" | "InvalidPayload">

export type UnwrapPromise = Expect<Equal<Unwrap<Promise<number>>, number>>
export type UnwrapPlain = Expect<Equal<Unwrap<string>, string>>
export type UnwrapOneLevel = Expect<Equal<Unwrap<Promise<Promise<number>>>, Promise<number>>>
export type UnwrapUnion = Expect<Equal<Unwrap<Promise<string> | number>, string | number>>
export type ElementArray = Expect<Equal<ElementOf<string[]>, string>>
export type ElementReadonly = Expect<Equal<ElementOf<readonly (1 | 2)[]>, 1 | 2>>
export type ElementNotArray = Expect<Equal<ElementOf<string>, never>>
export type ValueOfResult = Expect<Equal<ResultValue<Parsed>, { readonly source: string }>>
export type ErrorOfResult = Expect<Equal<ResultError<Parsed>, "InvalidJson" | "InvalidPayload">>
export type ValueOfNever = Expect<Equal<ResultValue<Result<never, string>>, never>>
export type ValueNotResult = Expect<Equal<ResultValue<string>, never>>
export type InputOfHandler = Expect<Equal<HandlerInput<(event: JobFailed) => void>, JobFailed>>
export type InputOfSecond = Expect<Equal<HandlerInput<(event: JobFailed, at: number) => void>, JobFailed>>
export type InputNotFunction = Expect<Equal<HandlerInput<string>, never>>

const parsed: Result<number, string> = { ok: true, value: 3 }
const count = valueOr(parsed, 0)
export type ValueOrType = Expect<Equal<typeof count, number>>

const describe = (event: JobFailed): string => `${event.jobId}: ${event.reason}`
const line = callHandler(describe, { _tag: "JobFailed", jobId: "j1", reason: "timeout" })
export type CallHandlerType = Expect<Equal<typeof line, string>>

export function typeChecks() {
  // @ts-expect-error: the fallback must be a number, the success type of the result
  valueOr(parsed, "none")
  // @ts-expect-error: the input must be a JobFailed
  callHandler(describe, { jobId: "j1" })
  // @ts-expect-error: a string is not a Result
  valueOr("nope", 0)
}

test("valueOr returns the value of a success", () => expect(valueOr(parsed, 0)).toBe(3))
test("valueOr returns the fallback for a failure", () => {
  const failed = (): Result<number, string> => ({ ok: false, error: "boom" })
  expect(valueOr(failed(), 7)).toBe(7)
})
test("callHandler passes the input through", () =>
  expect(callHandler(describe, { _tag: "JobFailed", jobId: "j2", reason: "oom" })).toBe("j2: oom"))
test("callHandler returns what the handler returns", () => expect(callHandler((n: number) => n * 2, 21)).toBe(42))
