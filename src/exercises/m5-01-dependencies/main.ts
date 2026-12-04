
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
  deps: LoggerPort & NotifyPort & ClockPort,
  job: Job,
  signal: AbortSignal,
): Promise<Result<void, NotifyFailed>> {
  deps.logger.info(`start ${job.id}`)
  const sent = await deps.notify.send(`${job.kind} ${job.id} at ${deps.clock.now()}`, signal)
  if (!sent.ok) {
    deps.logger.error(`failed ${job.id}: ${sent.error.message}`)
    return sent
  }
  deps.logger.info(`done ${job.id}`)
  return ok(undefined)
}

export type JobDeps = Parameters<typeof processJob>[0]

export function makeDeps(env: Env): JobDeps {
  return {
    logger: {
      info: (msg) => env.write(`INFO ${msg}`),
      error: (msg) => env.write(`ERROR ${msg}`),
    },
    clock: { now: env.now },
    notify: {
      async send(text, signal) {
        const status = await env.post(text, signal)
        return status >= 200 && status < 300 ? ok(undefined) : err(new NotifyFailed(status))
      },
    },
  }
}
