export interface RunOptions {
  readonly timeoutMs?: number
  readonly cwd?: string
  readonly env?: Readonly<Record<string, string>>
  readonly stdin?: string
}

interface Output {
  readonly stdout: string
  readonly stderr: string
}

export type RunResult =
  | ({ readonly _tag: "Exited"; readonly code: number } & Output)
  | ({ readonly _tag: "Signaled"; readonly signal: string } & Output)
  | ({ readonly _tag: "TimedOut"; readonly afterMs: number } & Output)
  | { readonly _tag: "SpawnFailed"; readonly message: string }

export async function run(cmd: readonly string[], options: RunOptions = {}): Promise<RunResult> {
  let child: Bun.Subprocess<"pipe", "pipe", "pipe">
  try {
    child = Bun.spawn([...cmd], {
      ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
      env: options.env === undefined ? process.env : { ...options.env },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    })
  } catch (error) {
    return { _tag: "SpawnFailed", message: error instanceof Error ? error.message : String(error) }
  }

  let timedOut = false
  const timer =
    options.timeoutMs === undefined
      ? undefined
      : setTimeout(() => {
          timedOut = true
          child.kill("SIGKILL")
        }, options.timeoutMs)

  child.stdin.write(options.stdin ?? "")
  void child.stdin.end()

  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  clearTimeout(timer)

  if (timedOut) return { _tag: "TimedOut", afterMs: options.timeoutMs ?? 0, stdout, stderr }
  if (child.signalCode !== null) return { _tag: "Signaled", signal: String(child.signalCode), stdout, stderr }
  return { _tag: "Exited", code: child.exitCode ?? -1, stdout, stderr }
}
