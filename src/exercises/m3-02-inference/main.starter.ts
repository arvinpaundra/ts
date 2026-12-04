// Relay publishes a fixed set of topics and registers webhook routes. Declare the topics once and let
// the type come from the value, so a typo in a topic name is a compile error instead of a silent miss.
// Right now every name widens to `string` and the information is lost.
//
// Rules:
// - defineTopics(names) returns { names, is(name), assert(name) }. `names` keeps the exact tuple the
//   caller wrote, so T[number] is the union of the literal topic names.
// - is(name) is a type guard: true when name is one of the topics.
// - assert(name) returns the name typed as a topic, or throws Error("unknown topic: <name>").
// - route(path, handler) returns { path, handler }. The path keeps its literal type, the handler keeps
//   its own type. The caller must not need `as const`.

export function defineTopics(names: string[]) {
  return {
    names,
    is(name: string): name is string {
      return names.includes(name)
    },
    assert(name: string): string {
      const found = names.find((n) => n === name)
      if (found === undefined) throw new Error(`unknown topic: ${name}`)
      return found
    },
  }
}

export function route(path: string, handler: (body: unknown) => unknown): { path: string; handler: typeof handler } {
  return { path, handler }
}
