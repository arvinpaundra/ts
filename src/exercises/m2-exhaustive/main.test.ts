import { expect, test } from "bun:test"
import { describe, type JobEvent } from "./main.ts"

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Expect<T extends true> = T
export type Tags = Expect<Equal<JobEvent["_tag"], "JobQueued" | "JobStarted" | "JobFailed" | "JobSucceeded">>

test("queued", () => expect(describe({ _tag: "JobQueued", jobId: "j1" })).toBe("j1 queued"))
test("started", () => expect(describe({ _tag: "JobStarted", jobId: "j1", worker: "w2" })).toBe("j1 on w2"))
test("failed", () => expect(describe({ _tag: "JobFailed", jobId: "j1", reason: "timeout" })).toBe("j1 failed: timeout"))
test("succeeded", () => expect(describe({ _tag: "JobSucceeded", jobId: "j1", ms: 42 })).toBe("j1 done in 42ms"))
