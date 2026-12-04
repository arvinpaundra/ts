// Relay keeps its state in one nested value: the routes of every source and per-source job counts.
// A bug in the first version: addRoute pushed into a shared array, so two "snapshots" of the state
// changed together and the dashboard showed routes that were not saved yet.
// Write the updates as immutable functions that copy only what changes.
//
// Rules:
// - Never mutate the input (the tests pass deeply frozen state).
// - Every branch you did not change must be the SAME reference in the result (===).
// - addRoute(state, source, route) appends the route to that source's list (a new list if the
//   source had none).
// - removeRoute(state, source, routeId) removes that route. If the route is not there, return the
//   same state object.
// - retarget(state, source, routeId, target) replaces the target of that route. Other routes of the
//   source keep their identity. If the route is not there, return the same state object.
// - moveJob(state, source, from, to) takes one job out of `from` and puts it in `to` in that
//   source's counts. A source with no counts yet starts at zero everywhere. If `from` is 0 or
//   from === to, return the same state object.

export interface Route {
  readonly id: string
  readonly target: string
}
export type Status = "queued" | "running" | "failed" | "done"
export type JobCounts = Readonly<Record<Status, number>>
export interface RelayState {
  readonly routes: Readonly<Record<string, readonly Route[]>>
  readonly counts: Readonly<Record<string, JobCounts>>
}

export const emptyCounts: JobCounts = { queued: 0, running: 0, failed: 0, done: 0 }

export function addRoute(state: RelayState, _source: string, _route: Route): RelayState {
  return state
}

export function removeRoute(state: RelayState, _source: string, _routeId: string): RelayState {
  return state
}

export function retarget(state: RelayState, _source: string, _routeId: string, _target: string): RelayState {
  return state
}

export function moveJob(state: RelayState, _source: string, _from: Status, _to: Status): RelayState {
  return state
}
