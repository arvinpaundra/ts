// Relay tells the rest of the program what happens: a job started, a job failed, the queue drained.
// TypedEmitter<Events> is the notification hub. The event map says which payload each event carries,
// and the compiler should hold listeners and emitters to it. The starter is untyped: any name, any
// payload. tsc reports errors in the tests. Type it, then make the tests pass.
//
// Rules:
// - on(name, listener) registers a listener and returns a function that removes exactly that
//   registration.
// - once(name, listener) is like on, but the listener runs at most one time.
// - emit(name, payload) runs the listeners in registration order and returns how many ran.
// - Errors propagate after all listeners ran: if a listener throws, the others still run, then emit
//   rethrows the first error.
// - listenerCount(name) is the number of listeners registered for that event right now.
// - The payload is always passed, even for an event whose payload is undefined: emit("queue.drained",
//   undefined). (Making it optional needs conditional types, which M4 covers.)
// - Listeners live in a #private field.

type Listener<P> = (payload: P) => void

export class TypedEmitter<Events extends object> {
  #listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = {}

  on(name: any, listener: (payload: any) => void) {
    const set = this.#listeners[name] ?? new Set()
    set.add(listener)
    this.#listeners[name] = set
  }

  emit(name: any, payload: any) {
    for (const listener of this.#listeners[name] ?? []) listener(payload)
  }

  listenerCount(name: any): number {
    return this.#listeners[name]?.size ?? 0
  }
}
