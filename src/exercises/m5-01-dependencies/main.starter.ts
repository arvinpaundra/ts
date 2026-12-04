// Relay's worker reports every job it handles to an upstream notifier. It needs a logger, a
// notifier and a clock, and nothing else. Instead of reaching for globals, each function takes its
// dependencies as one `deps` argument typed as the intersection of the ports it uses.
//
// Rules:
// - processJob(deps, job, signal) logs `start <job.id>` with logger.info, then calls
//   notify.send(`<job.kind> <job.id> at <clock.now()>`, signal).
// - If send returns an error, log `failed <job.id>: <error.message>` with logger.error and return
//   that error as an err. Otherwise log `done <job.id>` with logger.info and return ok(undefined).
// - processJob asks for exactly LoggerPort & NotifyPort & ClockPort: no more, no less.
// - makeDeps(env) builds that one object from three plain functions:
//   logger.info(msg) calls env.write(`INFO ${msg}`), logger.error(msg) calls env.write(`ERROR ${msg}`),
//   clock.now is env.now, and notify.send(text, signal) calls env.post(text, signal) and turns the
//   status it returns into a Result: 200 to 299 is ok(undefined), any other status is err(new NotifyFailed(status)).
// - Its return type is the requirements of processJob, derived with Parameters<typeof processJob>[0].
//   That line is given, so a new port added to processJob is demanded of makeDeps automatically.

export type Result<A, E> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: E }
export const ok = <A>(value: A): Result<A, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface Job {
  readonly id: string
  readonly kind: string
  readonly payload: string
  readonly attempt: number
}

export class NotifyFailed extends Error {
  readonly _tag = "NotifyFailed"
  constructor(readonly status: number) {
    super(`notify failed: ${status}`)
  }
}

export interface LoggerPort {
  readonly logger: { info(msg: string): void; error(msg: string): void }
}
export interface ClockPort {
  readonly clock: { now(): number }
}
export interface NotifyPort {
  readonly notify: { send(text: string, signal: AbortSignal): Promise<Result<void, NotifyFailed>> }
}

export interface Env {
  readonly write: (line: string) => void
  readonly now: () => number
  readonly post: (text: string, signal: AbortSignal) => Promise<number>
}

export async function processJob(
  deps: LoggerPort,
  job: Job,
  _signal: AbortSignal,
): Promise<Result<void, NotifyFailed>> {
  deps.logger.info(`start ${job.id}`)
  return ok(undefined)
}

export type JobDeps = Parameters<typeof processJob>[0]

export function makeDeps(env: Env): JobDeps {
  return {
    logger: {
      info: (msg) => env.write(`INFO ${msg}`),
      error: (msg) => env.write(`ERROR ${msg}`),
    },
  }
}
