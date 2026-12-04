export function defineTopics<const T extends readonly string[]>(names: T) {
  return {
    names,
    is(name: string): name is T[number] {
      return names.includes(name)
    },
    assert(name: string): T[number] {
      const found = names.find((n) => n === name)
      if (found === undefined) throw new Error(`unknown topic: ${name}`)
      return found
    },
  } as const
}

export function route<const P extends string, H extends (body: unknown) => unknown>(
  path: P,
  handler: H,
): { path: P; handler: H } {
  return { path, handler }
}
