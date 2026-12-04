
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

async function rejectsWith(promise: Promise<unknown>, message: string): Promise<boolean> {
  try {
    await promise
    return false
  } catch (error) {
    return error instanceof Error && error.message === message
  }
}

export function makeFakeStore(): JobStore {
  const jobs = new Map<string, Job>()
  return {
    async enqueue(job) {
      if (jobs.has(job.id)) throw new Error(`duplicate ${job.id}`)
      jobs.set(job.id, { id: job.id, kind: job.kind, status: "queued" })
    },
    async claim() {
      for (const job of jobs.values()) {
        if (job.status === "queued") {
          const running: Job = { ...job, status: "running" }
          jobs.set(job.id, running)
          return { ...running }
        }
      }
      return undefined
    },
    async complete(id) {
      const job = jobs.get(id)
      if (job === undefined || job.status !== "running") throw new Error(`not running: ${id}`)
      jobs.set(id, { ...job, status: "done" })
    },
    async get(id) {
      const job = jobs.get(id)
      return job === undefined ? undefined : { ...job }
    },
  }
}

export async function runStoreContract(makeStore: () => JobStore): Promise<void> {
  {
    const store = makeStore()
    check((await store.get("nope")) === undefined, "get of an unknown id is undefined")
    check((await store.claim()) === undefined, "claim on an empty store is undefined")
    await store.enqueue({ id: "j1", kind: "email" })
    const job = await store.get("j1")
    check(job?.status === "queued" && job.kind === "email", "a new job is queued with its kind")
  }
  {
    const store = makeStore()
    await store.enqueue({ id: "a", kind: "email" })
    await store.enqueue({ id: "b", kind: "sms" })
    await store.enqueue({ id: "c", kind: "push" })
    check((await store.claim())?.id === "a", "claim returns the oldest job first")
    check((await store.get("a"))?.status === "running", "a claimed job is running")
    check((await store.claim())?.id === "b", "a claimed job is not handed out again")
    check((await store.claim())?.id === "c", "the third claim is the third job")
    check((await store.claim()) === undefined, "nothing left to claim")
  }
  {
    const store = makeStore()
    await store.enqueue({ id: "a", kind: "email" })
    check(await rejectsWith(store.complete("a"), "not running: a"), "completing a queued job rejects")
    check(await rejectsWith(store.complete("zzz"), "not running: zzz"), "completing an unknown id rejects")
    await store.claim()
    await store.complete("a")
    check((await store.get("a"))?.status === "done", "a completed job is done")
    check(await rejectsWith(store.complete("a"), "not running: a"), "completing twice rejects")
  }
  {
    const store = makeStore()
    await store.enqueue({ id: "a", kind: "email" })
    check(await rejectsWith(store.enqueue({ id: "a", kind: "sms" }), "duplicate a"), "a duplicate id rejects")
    check((await store.get("a"))?.kind === "email", "a rejected duplicate leaves the job unchanged")
  }
  {
    const store = makeStore()
    await store.enqueue({ id: "a", kind: "email" })
    const copy = await store.get("a")
    if (copy !== undefined) Object.assign(copy, { status: "done", kind: "hacked" })
    const again = await store.get("a")
    check(again?.status === "queued" && again.kind === "email", "get returns a copy")
    const claimed = await store.claim()
    if (claimed !== undefined) Object.assign(claimed, { status: "queued" })
    check((await store.get("a"))?.status === "running", "claim returns a copy")
  }
}
