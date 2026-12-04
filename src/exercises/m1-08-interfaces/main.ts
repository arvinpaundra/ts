export interface Sink {
  readonly name: string
  write(line: string): void
  flush(): readonly string[]
}

export interface BufferedSink extends Sink {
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
    if (this.lines.length > this.capacity) this.lines.shift()
  }

  flush(): readonly string[] {
    const lines = this.lines
    this.lines = []
    return lines
  }
}
