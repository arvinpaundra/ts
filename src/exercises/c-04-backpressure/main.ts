export type Received<T> = { readonly done: false; readonly value: T } | { readonly done: true }

interface BlockedSender<T> {
  readonly value: T
  readonly resolve: () => void
  readonly reject: (error: Error) => void
}

export class Channel<T> implements AsyncIterable<T> {
  readonly #buffer: { readonly value: T }[] = []
  readonly #senders: BlockedSender<T>[] = []
  readonly #receivers: ((r: Received<T>) => void)[] = []
  #closed = false

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error("capacity must be at least 1")
  }

  send(value: T): Promise<void> {
    if (this.#closed) return Promise.reject(new Error("channel closed"))
    const receiver = this.#receivers.shift()
    if (receiver !== undefined) {
      receiver({ done: false, value })
      return Promise.resolve()
    }
    if (this.#buffer.length < this.capacity) {
      this.#buffer.push({ value })
      return Promise.resolve()
    }
    return new Promise<void>((resolve, reject) => this.#senders.push({ value, resolve, reject }))
  }

  receive(): Promise<Received<T>> {
    const slot = this.#buffer.shift()
    if (slot !== undefined) {
      const sender = this.#senders.shift()
      if (sender !== undefined) {
        this.#buffer.push({ value: sender.value })
        sender.resolve()
      }
      return Promise.resolve({ done: false, value: slot.value })
    }
    if (this.#closed) return Promise.resolve({ done: true })
    return new Promise((resolve) => this.#receivers.push(resolve))
  }

  close(): void {
    if (this.#closed) return
    this.#closed = true
    for (const receiver of this.#receivers.splice(0)) receiver({ done: true })
    for (const sender of this.#senders.splice(0)) sender.reject(new Error("channel closed"))
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, unknown> {
    for (;;) {
      const received = await this.receive()
      if (received.done) return
      yield received.value
    }
  }
}
