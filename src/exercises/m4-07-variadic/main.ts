
export type Concat<A extends readonly unknown[], B extends readonly unknown[]> = [...A, ...B]

export type Tail<T extends readonly unknown[]> = T extends readonly [unknown, ...infer Rest] ? Rest : []

export function partial<A extends unknown[], B extends unknown[], R>(
  fn: (...args: [...A, ...B]) => R,
  ...first: A
): (...rest: B) => R {
  return (...rest) => fn(...first, ...rest)
}

export function withContext<Ctx, Args extends unknown[], R>(
  fn: (...args: Args) => R,
  onCall: (ctx: Ctx) => void,
): (ctx: Ctx, ...args: Args) => R {
  return (ctx, ...args) => {
    onCall(ctx)
    return fn(...args)
  }
}
