import { expect, test } from "bun:test"
import { partial, withContext, type Concat, type Tail } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type Joined = Expect<Equal<Concat<[string], [number, boolean]>, [string, number, boolean]>>
export type JoinedEmpty = Expect<Equal<Concat<[], [number]>, [number]>>
export type Rest = Expect<Equal<Tail<[string, number, boolean]>, [number, boolean]>>
export type RestOne = Expect<Equal<Tail<[string]>, []>>
export type RestNone = Expect<Equal<Tail<[]>, []>>

const record = (source: string, attempt: number, flag: boolean): string => `${source}:${attempt}:${flag}`
const queued = (jobId: string, attempt: number): number => jobId.length + attempt

export function typeChecks() {
  const fromGithub = partial(record, "github")
  type FromGithub = Expect<Equal<typeof fromGithub, (rest_0: number, rest_1: boolean) => string>>
  const a: FromGithub = true

  const full = partial(record, "github", 1, true)
  type Full = Expect<Equal<typeof full, () => string>>
  const b: Full = true

  const traced = withContext(queued, (ctx: { requestId: string }) => void ctx.requestId)
  type Traced = Expect<Equal<typeof traced, (ctx: { requestId: string }, jobId: string, attempt: number) => number>>
  const c: Traced = true
  return [a, b, c]
}
export function misuse() {
  const fromGithub = partial(record, "github")
  // @ts-expect-error: attempt must be a number
  fromGithub("1", true)
  // @ts-expect-error: the boolean is missing
  fromGithub(1)
  // @ts-expect-error: the first fixed argument must be a string
  partial(record, 1)
  const traced = withContext(queued, (ctx: { requestId: string }) => void ctx.requestId)
  // @ts-expect-error: ctx comes first
  traced("j1", 1)
  // @ts-expect-error: ctx needs a requestId
  traced({ id: "r1" }, "j1", 1)
}

test("partial fixes the leading arguments", () => {
  const fromGithub = partial(record, "github")
  expect(fromGithub(2, true)).toBe("github:2:true")
  expect(partial(record, "stripe", 1, false)()).toBe("stripe:1:false")
})

test("partial with no arguments is the same function", () => {
  expect(partial(queued)("job", 2)).toBe(5)
})

test("withContext runs onCall first and passes the rest to fn", () => {
  const calls: string[] = []
  const traced = withContext(
    (jobId: string, attempt: number) => {
      calls.push(`run ${jobId}`)
      return attempt * 2
    },
    (ctx: { requestId: string }) => calls.push(`ctx ${ctx.requestId}`),
  )
  expect(traced({ requestId: "r1" }, "j1", 4)).toBe(8)
  expect(calls).toEqual(["ctx r1", "run j1"])
})
