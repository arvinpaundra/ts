// `tsbox stop` first killed containers with SIGKILL straight away. A database container lost its
// last writes because it never got to flush. The fix is a grace period: ask with SIGTERM, wait,
// and only then force with SIGKILL. Your version must be testable without waiting, so time comes
// in as a `Timers` port. This version has bugs.
//
// Rules:
// - exitCodeForSignal(signal) is 128 + the signal number (SIGHUP 1, SIGINT 2, SIGQUIT 3,
//   SIGKILL 9, SIGTERM 15): what a shell reports for a killed process.
// - stopWithGrace(child, graceMs, timers):
//   - child already exited (exitCode not null): send nothing, return AlreadyExited with its code.
//   - otherwise send SIGTERM and schedule ONE timer of exactly `graceMs`.
//   - child exits before the timer fires: Graceful with its code, the timer is cleared, SIGKILL is
//     never sent.
//   - the timer fires first: send SIGKILL once and return Killed with the code it exits with.
// - forwardSignals(source, child, signals): each listed signal received by `source` is forwarded
//   to the child; the returned function removes exactly those listeners.
export type Signal = "SIGHUP" | "SIGINT" | "SIGQUIT" | "SIGKILL" | "SIGTERM"

export function exitCodeForSignal(signal: Signal): number {
  return signal === "SIGKILL" ? 137 : 143
}

export interface Stoppable {
  readonly exitCode: number | null
  readonly exited: Promise<number>
  kill(signal: "SIGTERM" | "SIGKILL"): void
}

export interface Timers {
  setTimeout(fn: () => void, ms: number): number
  clearTimeout(handle: number): void
}

export type StopOutcome =
  | { readonly _tag: "AlreadyExited"; readonly code: number }
  | { readonly _tag: "Graceful"; readonly code: number }
  | { readonly _tag: "Killed"; readonly code: number }

export async function stopWithGrace(child: Stoppable, _graceMs: number, _timers: Timers): Promise<StopOutcome> {
  child.kill("SIGKILL")
  return { _tag: "Killed", code: await child.exited }
}

export interface SignalSource {
  on(signal: Signal, listener: () => void): void
  off(signal: Signal, listener: () => void): void
}

export function forwardSignals(
  source: SignalSource,
  child: { kill(signal: Signal): void },
  signals: readonly Signal[],
): () => void {
  for (const signal of signals) source.on(signal, () => child.kill(signal))
  return () => {}
}

export function realTimers(): Timers {
  throw new Error("not implemented")
}
