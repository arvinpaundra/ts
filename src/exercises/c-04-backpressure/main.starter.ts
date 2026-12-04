// Relay's webhook intake produces events faster than the notifier can send them. If the producer
// never waits, the queue between them grows until the process runs out of memory. A bounded channel
// makes the producer wait when the consumer is behind: that is backpressure.
//
// Rules:
// - new Channel<T>(capacity): capacity must be an integer of at least 1, otherwise the constructor
//   throws Error("capacity must be at least 1").
// - send(value) resolves once the value is accepted: handed to a receiver that is already waiting,
//   or stored in the buffer. If the buffer already holds `capacity` values, the returned promise
//   stays pending until a receive() makes room. Values come out in the order they were sent.
// - receive() resolves { done: false, value } with the oldest value. If there is none it waits for a
//   send. After close() and once the buffer is empty it resolves { done: true }.
// - close() lets already buffered values be received, ends waiting receivers with { done: true } and
//   rejects blocked senders with Error("channel closed"). send() after close rejects with the same
//   error. Closing twice is fine.
// - `for await (const x of channel)` yields every value until the channel is closed and drained.

export type Received<T> = { readonly done: false; readonly value: T } | { readonly done: true }

export class Channel<T> implements AsyncIterable<T> {
  readonly #items: T[] = []

  constructor(readonly capacity: number) {}

  async send(value: T): Promise<void> {
    this.#items.push(value)
  }

  async receive(): Promise<Received<T>> {
    const [value] = this.#items.splice(0, 1)
    return value === undefined ? { done: true } : { done: false, value }
  }

  close(): void {}

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, unknown> {
    for (;;) {
      const received = await this.receive()
      if (received.done) return
      yield received.value
    }
  }
}
