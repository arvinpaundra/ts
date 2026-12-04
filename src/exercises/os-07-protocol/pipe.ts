export interface Duplex {
  readonly incoming: AsyncIterable<string>
  write(text: string): void
  close(): void
}

function channel() {
  const queue: string[] = []
  let ended = false
  let wake: (() => void) | undefined
  return {
    push(text: string): void {
      if (ended) return
      queue.push(text)
      wake?.()
    },
    end(): void {
      ended = true
      wake?.()
    },
    async *[Symbol.asyncIterator](): AsyncGenerator<string> {
      for (;;) {
        const next = queue.shift()
        if (next !== undefined) {
          yield next
        } else if (ended) {
          return
        } else {
          await new Promise<void>((resolve) => {
            wake = resolve
          })
          wake = undefined
        }
      }
    },
  }
}

export function duplexPair(): readonly [Duplex, Duplex] {
  const aToB = channel()
  const bToA = channel()
  return [
    { incoming: bToA, write: (text) => aToB.push(text), close: () => aToB.end() },
    { incoming: aToB, write: (text) => bToA.push(text), close: () => bToA.end() },
  ]
}
