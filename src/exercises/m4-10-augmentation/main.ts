export interface JobPayloads {
  "email.send": { to: string; subject: string }
}

export interface JobPayloads {
  "webhook.deliver": { url: string; body: string }
}

export interface JobPayloads {
  "report.build": { name: string; days: number }
}

export type JobKind = keyof JobPayloads
export interface Job<K extends JobKind> {
  readonly kind: K
  readonly payload: JobPayloads[K]
}

export function createQueue() {
  const jobs: Job<JobKind>[] = []
  return {
    enqueue<K extends JobKind>(kind: K, payload: JobPayloads[K]): void {
      const job: Job<K> = { kind, payload }
      jobs.push(job)
    },
    size(): number {
      return jobs.length
    },
    drain(): Job<JobKind>[] {
      return jobs.splice(0, jobs.length)
    },
  }
}
