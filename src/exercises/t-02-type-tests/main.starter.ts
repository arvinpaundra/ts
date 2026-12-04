// Relay's type-level code (route params, Result helpers) has tests that are types, not values.
// They only work if the helpers are exact. Today they are the naive versions from a blog post,
// and they say "equal" for things that are not. Fix all five.
//
// Rules:
// - Equal<A, B> is true only when A and B are the SAME type. Not merely assignable to each other:
//   `any` is not equal to `1`, `{ a: 1 } | { b: 2 }` is not equal to `{ a: 1 }`, and
//   `readonly string[]` is not equal to `string[]`.
// - IsAny<T> is true only for `any`. Not for `unknown`, not for `never`.
// - IsNever<T> is true only for `never`, and IsNever<never> must be true (beware of distribution).
// - Expect<T> accepts only `true`: Expect<Equal<1, 2>> is a compile error.
// - ExpectFalse<T> accepts only `false`: ExpectFalse<Equal<1, 1>> is a compile error.

export type Equal<A, B> = [A] extends [B] ? true : false
export type IsAny<T> = true
export type IsNever<T> = T extends never ? true : false
export type Expect<T> = T
export type ExpectFalse<T> = T
