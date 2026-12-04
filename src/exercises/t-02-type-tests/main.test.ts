import { expect, test } from "bun:test"
import type { Equal, Expect, ExpectFalse, IsAny, IsNever } from "./main.ts"

type Job = { readonly id: string; readonly attempt: number }

export type SameLiteral = Expect<Equal<1, 1>>
export type SameObject = Expect<Equal<Job, { readonly id: string; readonly attempt: number }>>
export type SameUnion = Expect<Equal<"a" | "b", "b" | "a">>
export type SameNever = Expect<Equal<never, never>>
export type SameAny = Expect<Equal<any, any>>
export type WiderIsNotEqual = ExpectFalse<Equal<1, number>>
export type NarrowerIsNotEqual = ExpectFalse<Equal<number, 1>>
export type AnyIsNotOne = ExpectFalse<Equal<any, 1>>
export type OneIsNotAny = ExpectFalse<Equal<1, any>>
export type AnyIsNotUnknown = ExpectFalse<Equal<any, unknown>>
export type NeverIsNotOne = ExpectFalse<Equal<never, 1>>
export type UnionIsNotMember = ExpectFalse<Equal<{ a: 1 } | { b: 2 }, { a: 1 }>>
export type ReadonlyArrayDiffers = ExpectFalse<Equal<readonly string[], string[]>>
export type ReadonlyKeyDiffers = ExpectFalse<Equal<{ readonly id: string }, { id: string }>>
export type OptionalDiffers = ExpectFalse<Equal<{ id?: string }, { id: string | undefined }>>

export type AnyIsAny = Expect<IsAny<any>>
export type UnknownIsNotAny = ExpectFalse<IsAny<unknown>>
export type NeverIsNotAny = ExpectFalse<IsAny<never>>
export type NumberIsNotAny = ExpectFalse<IsAny<number>>
export type ObjectIsNotAny = ExpectFalse<IsAny<Job>>

export type NeverIsNever = Expect<IsNever<never>>
export type UndefinedIsNotNever = ExpectFalse<IsNever<undefined>>
export type UnionIsNotNever = ExpectFalse<IsNever<1 | 2>>
export type AnyIsNotNever = ExpectFalse<IsNever<any>>
export type EmptyObjectIsNotNever = ExpectFalse<IsNever<{}>>

// @ts-expect-error: Expect only accepts true
export type ExpectRejectsFalse = Expect<false>
// @ts-expect-error: Expect only accepts true
export type ExpectRejectsBoolean = Expect<boolean>
// @ts-expect-error: Equal<1, 2> is false
export type ExpectRejectsUnequal = Expect<Equal<1, 2>>
// @ts-expect-error: ExpectFalse only accepts false
export type ExpectFalseRejectsTrue = ExpectFalse<true>
// @ts-expect-error: Equal<1, 1> is true
export type ExpectFalseRejectsEqual = ExpectFalse<Equal<1, 1>>

test("the type tests are checked by the compiler", () => {
  const ok: Expect<Equal<Job["attempt"], number>> = true
  expect(ok).toBe(true)
})
