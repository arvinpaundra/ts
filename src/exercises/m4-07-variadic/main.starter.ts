// Relay's handlers take different argument lists: (source, body), (jobId, attempt), and so on.
// Two helpers need to work for all of them without losing the argument types:
// `partial` fixes the first arguments of a handler, and `withContext` wraps a handler so callers
// pass a request context first. Tuple types can be spread inside other tuple types, which
// lets one signature describe every argument list.
// The starter's helpers accept anything and return functions over `unknown[]`.
//
// Rules:
// - Concat<A, B> is the tuple A followed by B. Concat<[1], [2, 3]> is [1, 2, 3].
// - Tail<T> is T without its first element. Tail<[]> is [].
// - partial(fn, ...first) returns a function over the arguments of fn that `first` did not cover.
//   Passing arguments of the wrong type, or too many, is a compile error. The result returns what
//   fn returns.
// - withContext(fn, onCall) returns a function with one extra first parameter, `ctx`. Each call runs
//   onCall(ctx), then fn with the remaining arguments, and returns fn's result.
// - Labeled tuple elements (`[source: string, body: string]`) keep their names in editor hints.

// TODO: a tuple type can spread other tuple types: [...A, ...B]
export type Concat<A extends readonly unknown[], B extends readonly unknown[]> = unknown[]

export type Tail<T extends readonly unknown[]> = unknown[]

export function partial<R>(fn: (...args: any[]) => R, ...first: unknown[]): (...rest: unknown[]) => R {
  return (...rest) => fn(...first, ...rest)
}

export function withContext<R>(fn: (...args: any[]) => R, onCall: (ctx: any) => void): (...args: any[]) => R {
  return (ctx, ...args) => {
    onCall(ctx)
    return fn(...args)
  }
}
