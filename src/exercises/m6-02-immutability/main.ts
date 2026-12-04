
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

export function addRoute(state: RelayState, source: string, route: Route): RelayState {
  const current = state.routes[source] ?? []
  return { ...state, routes: { ...state.routes, [source]: [...current, route] } }
}

export function removeRoute(state: RelayState, source: string, routeId: string): RelayState {
  const current = state.routes[source]
  if (current === undefined || !current.some((r) => r.id === routeId)) return state
  return { ...state, routes: { ...state.routes, [source]: current.filter((r) => r.id !== routeId) } }
}

export function retarget(state: RelayState, source: string, routeId: string, target: string): RelayState {
  const current = state.routes[source]
  if (current === undefined || !current.some((r) => r.id === routeId)) return state
  const next = current.map((r) => (r.id === routeId ? { ...r, target } : r))
  return { ...state, routes: { ...state.routes, [source]: next } }
}

export function moveJob(state: RelayState, source: string, from: Status, to: Status): RelayState {
  const current = state.counts[source] ?? emptyCounts
  if (from === to || current[from] === 0) return state
  const next: JobCounts = { ...current, [from]: current[from] - 1, [to]: current[to] + 1 }
  return { ...state, counts: { ...state.counts, [source]: next } }
}
