// Relay normalizes every incoming webhook before it looks at it. Each rule is a small data-last
// function (it takes the webhook last, so it fits in a pipeline), and flow glues them together.
// pipe and flow are given. Write the four steps and the pipeline.
//
// Rules:
// - trimSource removes leading and trailing whitespace from the source.
// - lowercaseSource lowercases the source.
// - dropHopByHop removes the headers connection, keep-alive, transfer-encoding and upgrade. Header
//   names match in any letter case. Other headers stay as they are.
// - capBody(max) returns a step that cuts the body to its first max characters. A body that is
//   already short enough comes back as the SAME webhook object, not a copy.
// - normalize(maxBody) returns a function that runs trimSource, lowercaseSource, dropHopByHop and
//   capBody(maxBody) in that order. Build it with flow.
// - No step changes its input.

export interface RawWebhook {
  readonly source: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}

export function pipe<A>(a: A): A
export function pipe<A, B>(a: A, ab: (a: A) => B): B
export function pipe<A, B, C>(a: A, ab: (a: A) => B, bc: (b: B) => C): C
export function pipe(a: unknown, ...fns: Array<(x: unknown) => unknown>): unknown {
  return fns.reduce((acc, f) => f(acc), a)
}

export function flow<A extends unknown[], B>(ab: (...a: A) => B): (...a: A) => B
export function flow<A extends unknown[], B, C>(ab: (...a: A) => B, bc: (b: B) => C): (...a: A) => C
export function flow<A extends unknown[], B, C, D>(ab: (...a: A) => B, bc: (b: B) => C, cd: (c: C) => D): (...a: A) => D
export function flow<A extends unknown[], B, C, D, E>(
  ab: (...a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
): (...a: A) => E
export function flow(
  first: (...args: never[]) => unknown,
  ...rest: Array<(x: unknown) => unknown>
): (...args: never[]) => unknown {
  return (...args) => rest.reduce((acc, f) => f(acc), first(...args))
}

export const trimSource = (w: RawWebhook): RawWebhook => w

export const lowercaseSource = (w: RawWebhook): RawWebhook => w

export const dropHopByHop = (w: RawWebhook): RawWebhook => w

export const capBody =
  (max: number) =>
  (w: RawWebhook): RawWebhook =>
    w

export const normalize = (maxBody: number) => (w: RawWebhook): RawWebhook => w
