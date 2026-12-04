// Relay's worker talks to a JobStore. Production uses a database; tests use an in-memory fake.
// A fake is only worth having if it behaves like the real store, so the rules live in ONE contract
// function that runs against any store: the real one in CI, the fake in unit tests.
// You write both: the fake, and the contract that keeps every fake honest.
//
// Rules for a JobStore:
// - enqueue({ id, kind }) adds a job with status "queued". Enqueueing an id that already exists
//   rejects with Error(`duplicate <id>`) and leaves the stored job unchanged.
// - claim() returns the OLDEST queued job and marks it "running". With nothing queued it returns
//   undefined. A claimed job is never handed out again.
// - complete(id) marks a running job "done". Anything else (unknown id, queued, already done)
//   rejects with Error(`not running: <id>`).
// - get(id) returns the job as it is now, or undefined. It returns a copy: changing the returned
//   object never changes the store.
//
// runStoreContract(makeStore) must throw (reject) when a store breaks any rule above, and
// resolve for a correct store. It calls makeStore() for a fresh empty store per scenario.

export type Status = "queued" | "running" | "done"

export interface Job {
  readonly id: string
  readonly kind: string
  readonly status: Status
}

export interface JobStore {
  enqueue(job: { readonly id: string; readonly kind: string }): Promise<void>
  claim(): Promise<Job | undefined>
  complete(id: string): Promise<void>
  get(id: string): Promise<Job | undefined>
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`contract: ${message}`)
}

export function makeFakeStore(): JobStore {
  const jobs = new Map<string, Job>()
  return {
    async enqueue(job) {
      jobs.set(job.id, { ...job, status: "queued" })
    },
    async claim() {
      return [...jobs.values()].pop()
    },
    async complete() {},
    async get(id) {
      return jobs.get(id)
    },
  }
}

export async function runStoreContract(makeStore: () => JobStore): Promise<void> {
  const store = makeStore()
  await store.enqueue({ id: "j1", kind: "email" })
  check((await store.get("j1"))?.status === "queued", "a new job is queued")
}
