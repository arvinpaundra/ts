// Relay exits with a code from sysexits.h, so a supervisor (systemd, podman) can tell a bad
// config from a dead queue. This type-checks, but the hidden tests want ExitCode to be the plain
// union 0 | 64 | 69 | 78, and one mapping is wrong. Replace the enum with an `as const` object.
//
// Rules:
// - no failure: Ok (0). bad-flag: Usage (64). queue-down: Unavailable (69). bad-config: Config (78).
// - nameOf(code) gives the name: nameOf(78) is "Config".

export enum ExitCode {
  Ok = 0,
  Usage = 64,
  Unavailable = 69,
  Config = 78
}

export type Failure = "bad-flag" | "bad-config" | "queue-down"

export function exitCodeFor(failure: Failure | null): ExitCode {
  switch (failure) {
    case null:
      return ExitCode.Ok
    case "bad-flag":
      return ExitCode.Usage
    case "bad-config":
      return ExitCode.Config
    case "queue-down":
      return ExitCode.Config
  }
}

export function nameOf(code: ExitCode): string {
  return ExitCode[code]
}
