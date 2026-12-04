import { appendFile, writeFile } from "node:fs/promises"
import { checkSocketPath, encodeState, flushLine, formatLogLine, frameLines, parseState, transition } from "./main.ts"
import type { ContainerState, MonitorEvent, Result, Stream } from "./main.ts"

export interface MonitorOptions {
  readonly cmd: readonly string[]
  readonly env?: Readonly<Record<string, string>>
  readonly logPath: string
  readonly socketPath: string
  readonly now: () => number
}

export interface Monitor {
  state(): ContainerState
  kill(signal: "SIGTERM" | "SIGKILL"): void
  readonly done: Promise<ContainerState>
  close(): void
}

export async function startMonitor(options: MonitorOptions): Promise<Result<Monitor, string>> {
  const path = checkSocketPath(options.socketPath)
  if (!path.ok) return path

  let state: ContainerState = { _tag: "Created" }
  const apply = (event: MonitorEvent): void => {
    const next = transition(state, event)
    if (!next.ok) throw new Error(next.error)
    state = next.value
  }

  await writeFile(options.logPath, "")
  let queue: Promise<void> = Promise.resolve()
  const log = (stream: Stream, line: string): void => {
    const text = `${formatLogLine(options.now(), stream, line)}\n`
    queue = queue.then(() => appendFile(options.logPath, text))
  }

  const listener = Bun.listen<undefined>({
    unix: options.socketPath,
    socket: {
      data(socket, data) {
        if (data.toString().trim() === "state") socket.write(encodeState(state))
        socket.end()
      },
    },
  })

  let child: Bun.Subprocess<"ignore", "pipe", "pipe">
  try {
    child = Bun.spawn([...options.cmd], {
      env: { ...options.env },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    })
  } catch {
    apply({ _tag: "SpawnFailed", at: options.now() })
    return { ok: true, value: { state: () => state, kill() {}, done: Promise.resolve(state), close: () => listener.stop(true) } }
  }
  apply({ _tag: "Started", pid: child.pid, at: options.now() })

  async function pump(stream: Stream, source: ReadableStream<Uint8Array>): Promise<void> {
    const decoder = new TextDecoder()
    let carry = ""
    for await (const chunk of source) {
      const framed = frameLines(carry, decoder.decode(chunk, { stream: true }))
      carry = framed.carry
      for (const line of framed.lines) log(stream, line)
    }
    for (const line of flushLine(carry + decoder.decode())) log(stream, line)
  }

  const done = (async (): Promise<ContainerState> => {
    const [code] = await Promise.all([child.exited, pump("stdout", child.stdout), pump("stderr", child.stderr)])
    await queue
    apply({ _tag: "Exited", code, at: options.now() })
    return state
  })()

  return {
    ok: true,
    value: { state: () => state, kill: (signal) => child.kill(signal), done, close: () => listener.stop(true) },
  }
}

export async function askState(socketPath: string): Promise<Result<ContainerState, string>> {
  let reply = ""
  const closed = Promise.withResolvers<void>()
  try {
    const socket = await Bun.connect<undefined>({
      unix: socketPath,
      socket: {
        data(_socket, data) {
          reply += data.toString()
        },
        close() {
          closed.resolve()
        },
      },
    })
    socket.write("state\n")
    await closed.promise
  } catch (cause) {
    return { ok: false, error: `cannot connect: ${cause instanceof Error ? cause.message : String(cause)}` }
  }
  return parseState(reply.trim())
}
