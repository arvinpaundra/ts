// Relay's deliver step shells out to `tar`, `git` and friends, and the first version built one shell
// string with user input in it. A source named "x; rm -rf ~" ran as a command. tsbox needs a
// `run(cmd, options)` that takes an argv ARRAY and gives back a typed result. This version has bugs.
//
// Rules (main.test.ts spawns `echo`, `sh`, `cat`, `sleep` and `bun -e`):
// - argv array, never a shell string: arguments containing spaces, quotes, `;` or `$` reach the
//   program unchanged.
// - Exited: the exit code, plus all of stdout and stderr as text. A non-zero code is a RESULT, not
//   a throw.
// - Signaled: the child died from a signal that nobody asked for; report its name ("SIGKILL").
// - TimedOut: `options.timeoutMs` passed while the child still ran; kill it, keep the output it
//   wrote before that, report `afterMs`. A child that finishes in time is not TimedOut.
// - SpawnFailed: the program does not exist. Return the message, do not throw.
// - `options.stdin` is written to the child's stdin and closed; `env` replaces the environment;
//   `cwd` sets the working directory.
// - Output larger than a pipe buffer (64 KiB) must not hang the child.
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
  const child = Bun.spawn(["sh", "-c", cmd.join(" ")], { cwd: options.cwd, stdout: "pipe" })
  const code = await child.exited
  const stdout = await new Response(child.stdout).text()
  return { _tag: "Exited", code, stdout, stderr: "" }
}
