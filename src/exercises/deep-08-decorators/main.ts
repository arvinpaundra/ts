export type Sink = (entry: { readonly name: string; readonly ms: number }) => void

export interface EventMap {
  readonly push: { readonly ref: string }
  readonly ping: { readonly zen: string }
  readonly release: { readonly tag: string }
}

export interface Registration {
  readonly source: string
  readonly routes: Readonly<Record<string, string>>
}

type AsyncMethod<This, Args extends unknown[], R> = (this: This, ...args: Args) => Promise<R>

export function retry(options: { readonly attempts: number }) {
  if (options.attempts < 1) throw new RangeError("attempts must be at least 1")
  return function <This, Args extends unknown[], R>(
    target: AsyncMethod<This, Args, R>,
    _context: ClassMethodDecoratorContext<This, AsyncMethod<This, Args, R>>
  ): AsyncMethod<This, Args, R> {
    return async function (this: This, ...args: Args): Promise<R> {
      let failure: unknown
      for (let attempt = 1; attempt <= options.attempts; attempt++) {
        try {
          return await target.call(this, ...args)
        } catch (error) {
          failure = error
        }
      }
      throw failure
    }
  }
}

export function timed(sink: Sink, now: () => number) {
  return function <This, Args extends unknown[], R>(
    target: AsyncMethod<This, Args, R>,
    context: ClassMethodDecoratorContext<This, AsyncMethod<This, Args, R>>
  ): AsyncMethod<This, Args, R> {
    const name = String(context.name)
    return async function (this: This, ...args: Args): Promise<R> {
      const start = now()
      try {
        return await target.call(this, ...args)
      } finally {
        sink({ name, ms: now() - start })
      }
    }
  }
}

const routesByMetadata = new WeakMap<object, Map<string, string>>()
const registry = new WeakMap<object, Registration>()

function routesFor(metadata: object): Map<string, string> {
  let routes = routesByMetadata.get(metadata)
  if (routes === undefined) {
    const parent: unknown = Object.getPrototypeOf(metadata)
    const inherited = typeof parent === "object" && parent !== null ? routesByMetadata.get(parent) : undefined
    routes = new Map(inherited)
    routesByMetadata.set(metadata, routes)
  }
  return routes
}

export function listens<E extends keyof EventMap>(event: E) {
  return function <This, Value extends (payload: EventMap[E]) => unknown>(
    _value: undefined,
    context: ClassFieldDecoratorContext<This, Value> & { readonly name: string; readonly private: false }
  ): void {
    routesFor(context.metadata).set(event, context.name)
  }
}

export function handler(source: string) {
  return function <C extends abstract new (...args: never[]) => object>(target: C, context: ClassDecoratorContext<C>): void {
    registry.set(target, { source, routes: Object.fromEntries(routesFor(context.metadata)) })
  }
}

export function registrationOf(target: abstract new (...args: never[]) => object): Registration | undefined {
  return registry.get(target)
}
