// Relay job handlers are classes. Three decorators remove the boilerplate:
//   @retry({ attempts })  re-runs an async method until it succeeds
//   @timed(sink, now)     reports how long an async method took
//   @listens(event)       marks a field as the handler for a webhook event
//   @handler(source)      class decorator that snapshots the routes collected by @listens
//
// Rules:
// - retry({ attempts: 0 }) throws a RangeError whose message contains "attempts".
// - retry calls the method up to `attempts` times, rethrows the LAST error, and passes `this` and the arguments through.
// - retry and timed only compile on methods that return a Promise. A synchronous method is a type error.
// - timed calls sink({ name, ms }) once per call, with the method name, even when the method throws. It reads time only through `now`.
// - listens only compiles on a non-private instance field whose value is a function that accepts EventMap[event].
// - Each class gets its own routes. A subclass inherits its parent's routes and adding to it must not change the parent's.
// - registrationOf(Class) returns { source, routes } where routes maps event name to field name.
// Run: bun test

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

export function retry(options: { readonly attempts: number }) {
  return function <This, Args extends unknown[], R>(
    target: (this: This, ...args: Args) => R,
    _context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => R>
  ) {
    return function (this: This, ...args: Args): R {
      return target.call(this, ...args)
    }
  }
}

export function timed(sink: Sink, now: () => number) {
  return function <This, Args extends unknown[], R>(
    target: (this: This, ...args: Args) => R,
    _context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => R>
  ) {
    return function (this: This, ...args: Args): R {
      const start = now()
      const result = target.call(this, ...args)
      sink({ name: "", ms: now() - start })
      return result
    }
  }
}

const routes = new Map<string, string>()
const registry = new WeakMap<object, Registration>()

export function listens<E extends keyof EventMap>(event: E) {
  return function <This, Value>(_value: undefined, context: ClassFieldDecoratorContext<This, Value>): void {
    routes.set(event, String(context.name))
  }
}

export function handler(source: string) {
  return function <C extends abstract new (...args: never[]) => object>(target: C, _context: ClassDecoratorContext<C>): void {
    registry.set(target, { source, routes: Object.fromEntries(routes) })
  }
}

export function registrationOf(target: abstract new (...args: never[]) => object): Registration | undefined {
  return registry.get(target)
}
