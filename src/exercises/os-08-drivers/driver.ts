export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface ContainerSpec {
  readonly id: string
  readonly image: string
  readonly cmd: readonly string[]
  readonly env: Readonly<Record<string, string>>
  readonly limits: { readonly memoryBytes?: number; readonly cpuQuota?: number; readonly pids?: number }
}

export type ContainerState =
  | { readonly _tag: "Created" }
  | { readonly _tag: "Running"; readonly pid: number; readonly startedAt: number }
  | { readonly _tag: "Exited"; readonly code: number; readonly finishedAt: number }

export type DriverError =
  | { readonly _tag: "NotFound"; readonly id: string }
  | { readonly _tag: "AlreadyExists"; readonly id: string }
  | { readonly _tag: "InvalidState"; readonly id: string; readonly state: ContainerState["_tag"] }
  | { readonly _tag: "SpawnFailed"; readonly id: string; readonly message: string }

export interface Capabilities {
  readonly isolation: "namespaces" | "none"
  readonly enforcesLimits: boolean
}

export interface Clock {
  now(): number
}

export interface Driver<C extends Capabilities = Capabilities> {
  readonly name: string
  readonly capabilities: C
  create(spec: ContainerSpec): Promise<Result<void, DriverError>>
  start(id: string): Promise<Result<ContainerState, DriverError>>
  stop(id: string, graceMs: number): Promise<Result<ContainerState, DriverError>>
  inspect(id: string): Promise<Result<ContainerState, DriverError>>
}

export type EnforcingCaps = { readonly isolation: "namespaces"; readonly enforcesLimits: true }

export function createLimited(driver: Driver<EnforcingCaps>, spec: ContainerSpec): Promise<Result<void, DriverError>> {
  return driver.create(spec)
}
