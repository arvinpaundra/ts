export type Signal = "SIGHUP" | "SIGINT" | "SIGQUIT" | "SIGKILL" | "SIGTERM"

const SIGNAL_NUMBER: Readonly<Record<Signal, number>> = {
  SIGHUP: 1,
  SIGINT: 2,
  SIGQUIT: 3,
  SIGKILL: 9,
  SIGTERM: 15,
}

export function exitCodeForSignal(signal: Signal): number {
  return 128 + SIGNAL_NUMBER[signal]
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

export async function stopWithGrace(child: Stoppable, graceMs: number, timers: Timers): Promise<StopOutcome> {
  if (child.exitCode !== null) return { _tag: "AlreadyExited", code: child.exitCode }

  let escalated = false
  child.kill("SIGTERM")
  const handle = timers.setTimeout(() => {
    escalated = true
    child.kill("SIGKILL")
  }, graceMs)

  const code = await child.exited
  timers.clearTimeout(handle)
  return escalated ? { _tag: "Killed", code } : { _tag: "Graceful", code }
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
  const listeners = signals.map((signal) => ({ signal, listener: () => child.kill(signal) }))
  for (const { signal, listener } of listeners) source.on(signal, listener)
  return () => {
    for (const { signal, listener } of listeners) source.off(signal, listener)
  }
}

export function realTimers(): Timers {
  const pending = new Map<number, ReturnType<typeof setTimeout>>()
  let next = 1
  return {
    setTimeout(fn, ms) {
      const id = next++
      pending.set(id, setTimeout(() => {
        pending.delete(id)
        fn()
      }, ms))
      return id
    },
    clearTimeout(id) {
      const timer = pending.get(id)
      if (timer !== undefined) clearTimeout(timer)
      pending.delete(id)
    },
  }
}
