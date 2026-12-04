export interface Job {
  readonly id: string
  readonly kind: string
}

export interface Notifier {
  send(text: string): Promise<void>
}

export type Dispatch = (notifiers: readonly Notifier[], job: Job) => Promise<number>

export const dispatch: Dispatch = async (notifiers, job) => {
  let failed = 0
  for (const notifier of notifiers) {
    try {
      await notifier.send(`${job.kind} ${job.id}`)
    } catch {
      failed++
    }
  }
  return failed
}
