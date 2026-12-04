
type Listener<P> = (payload: P) => void

export class TypedEmitter<Events extends object> {
  #listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = {}

  on<K extends keyof Events>(name: K, listener: Listener<Events[K]>): () => void {
    const entry: Listener<Events[K]> = (payload) => listener(payload)
    const set = this.#listeners[name] ?? new Set<Listener<Events[K]>>()
    set.add(entry)
    this.#listeners[name] = set
    return () => {
      set.delete(entry)
    }
  }

  once<K extends keyof Events>(name: K, listener: Listener<Events[K]>): () => void {
    const off = this.on(name, (payload) => {
      off()
      listener(payload)
    })
    return off
  }

  emit<K extends keyof Events>(name: K, payload: Events[K]): number {
    const snapshot = [...(this.#listeners[name] ?? [])]
    let failed = false
    let firstError: unknown
    for (const listener of snapshot) {
      try {
        listener(payload)
      } catch (error) {
        if (!failed) {
          failed = true
          firstError = error
        }
      }
    }
    if (failed) throw firstError
    return snapshot.length
  }

  listenerCount<K extends keyof Events>(name: K): number {
    return this.#listeners[name]?.size ?? 0
  }
}
