// Relay writes log lines to a Sink: stdout in production, memory in tests.
// tsc reports errors. Fix them, then make the tests pass.
//
// Rules:
// - MemorySink is named "memory" and keeps at most `capacity` lines. When it's full, the oldest
//   line is dropped.
// - flush() returns the lines written since the last flush, oldest first, and empties the sink.

export interface Sink {
  readonly name: string
  write(line: string): void
  flush(): readonly string[]
}

export interface BufferedSink extends Sink {
  readonly name: number
  readonly capacity: number
}

export class MemorySink implements BufferedSink {
  readonly name = "memory"
  readonly capacity: number
  private lines: string[] = []

  constructor(capacity: number) {
    this.capacity = capacity
  }

  write(line: string): void {
    this.lines.push(line)
  }
}
