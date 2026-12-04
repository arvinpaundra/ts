import { expect } from "bun:test"

const JOB_ID = /^job_[0-9a-z]{6,}$/

expect.extend({
  toBeValidJobId(received: unknown) {
    const pass = typeof received === "string" && JOB_ID.test(received)
    return {
      pass,
      message: () =>
        pass
          ? `expected ${String(received)} not to be a valid job id`
          : `expected ${String(received)} to be a valid job id (job_ and 6 or more lowercase letters or digits)`
    }
  }
})

declare module "bun:test" {
  interface Matchers<T> {
    toBeValidJobId(): void
  }
  interface AsymmetricMatchers {
    toBeValidJobId(): AsymmetricMatcher
  }
}
