// Relay's failure report is a chain of small steps: keep the failed events, format them, take the
// first few. pipe and flow let that read top to bottom, and their types must flow from each step
// into the next, so a step that expects the wrong input is a compile error. The starter runs
// correctly but every type is any, so nothing flows. tsc reports errors in the tests. Add the
// overloads and the predicate overload, then make the tests pass.
//
// Rules:
// - pipe(value, f1, ..., f6): passes value through the functions in order. With no functions it
//   returns value. Up to six functions.
// - flow(f1, ..., f6): returns a function that runs f1 first (it may take several arguments), then
//   passes the result through the rest. One to six functions.
// - map(f), filter(pred), take(n) are data-last: each returns a function that takes the array.
//   filter with a type predicate narrows the element type. take(n) keeps the first n elements.
// - summarize(events) keeps only JobFailed events, maps each to "<jobId>: <reason>" and takes the
//   first 3.

export interface JobStarted {
  readonly _tag: "JobStarted"
  readonly jobId: string
  readonly worker: string
}
export interface JobFailed {
  readonly _tag: "JobFailed"
  readonly jobId: string
  readonly reason: string
}
export interface JobSucceeded {
  readonly _tag: "JobSucceeded"
  readonly jobId: string
}
export type JobEvent = JobStarted | JobFailed | JobSucceeded

export function pipe(value: any, ...fns: Array<(x: any) => any>): any {
  return fns.reduce((acc, fn) => fn(acc), value)
}

export function flow(first: (...args: any[]) => any, ...rest: Array<(x: any) => any>): (...args: any[]) => any {
  return (...args) => rest.reduce((acc, fn) => fn(acc), first(...args))
}

export const map =
  (f: (a: any) => any) =>
  (xs: readonly any[]): any[] =>
    xs.map((x) => f(x))

export const filter =
  (pred: (a: any) => boolean) =>
  (xs: readonly any[]): any[] =>
    xs.filter((x) => pred(x))

export const take =
  (n: number) =>
  (xs: readonly any[]): any[] =>
    xs.slice(0, n)

export function summarize(events: readonly JobEvent[]): string[] {
  return pipe(
    events,
    filter((e: JobEvent) => e._tag === "JobFailed"),
    map((e) => `${e.jobId}: ${e.reason}`),
    take(3),
  )
}
