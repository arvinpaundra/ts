export function createMachine<S extends string>(config: { states: readonly S[]; initial: NoInfer<S> }) {
  let current: S = config.initial
  return {
    state(): S {
      return current
    },
    transition(next: S): void {
      if (!config.states.includes(next)) throw new Error(`unknown state: ${next}`)
      current = next
    },
  }
}

export function withDefault<T extends string>(values: readonly T[], fallback: NoInfer<T>) {
  return {
    values,
    pick(index: number): T {
      return values[index] ?? fallback
    },
  }
}
