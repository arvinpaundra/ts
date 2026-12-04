// Relay jobs move through a small set of states, and the config lists them once. A typo in `initial`
// ("stopped" instead of "stoped") was accepted, because the compiler counted it as one more state
// instead of checking it against the list. Tell inference which argument defines the type.
//
// Rules:
// - createMachine({ states, initial }) returns { state(), transition(next) }. S is the union of the
//   literal names in `states`. `initial` is checked against S and never widens it.
// - transition(next) throws Error("unknown state: <next>") when next is not in states. Otherwise it
//   becomes the current state.
// - withDefault(values, fallback) returns { values, pick(index) }. T comes from `values` only.
//   pick(index) gives values[index], or the fallback when the index is out of range.

export function createMachine<S extends string>(config: { states: readonly S[]; initial: S }) {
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

export function withDefault<T extends string>(values: readonly T[], fallback: T) {
  return {
    values,
    pick(index: number): T {
      return values[index] ?? fallback
    },
  }
}
