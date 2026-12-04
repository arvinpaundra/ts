// Relay lets plugins register their own job kinds. Core declares the registry, and each plugin adds a
// kind by declaring `interface JobPayloads` again: TypeScript merges all declarations of one interface
// into a single type. The queue below accepts only the built-in kind, so the plugin jobs don't compile.
//
// Rules:
// - JobPayloads is one interface assembled from several declarations in this file:
//   core: "email.send"      -> { to: string; subject: string }
//   webhook plugin: "webhook.deliver" -> { url: string; body: string }
//   report plugin: "report.build"     -> { name: string; days: number }
// - JobKind is keyof JobPayloads. Job<K> is { kind: K; payload: JobPayloads[K] }.
// - queue.enqueue(kind, payload) checks the payload against the kind it was given. A payload for
//   another kind is an error.
// - queue.size() counts waiting jobs. queue.drain() returns them in order and empties the queue.

// Core Relay declares the registry and one built-in job.
export interface JobPayloads {
  "email.send": { to: string; subject: string }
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
