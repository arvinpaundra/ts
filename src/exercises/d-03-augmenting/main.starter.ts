// Relay's job ids look like "job_a1b2c3": the prefix job_ and six or more lowercase letters or digits.
// Every test that checks an id repeats the regex. Make it a custom matcher: expect(id).toBeValidJobId().
//
// Rules:
// - The matcher passes only for strings that match /^job_[0-9a-z]{6,}$/. A number, undefined or an
//   uppercase id fails.
// - On failure, the message contains "to be a valid job id". With .not, a passing id fails with
//   a message containing "not to be a valid job id".
// - Add the type declarations, so that expect(x).toBeValidJobId() and expect.toBeValidJobId() compile
//   and the matcher takes no arguments. Use `declare module "bun:test"` and merge into
//   `Matchers<T>` and `AsymmetricMatchers`. The asymmetric form returns `AsymmetricMatcher`.
import { expect } from "bun:test"

expect.extend({
  toBeValidJobId(received: unknown) {
    const pass = typeof received === "string"
    return { pass, message: () => `received ${String(received)}` }
  }
})
