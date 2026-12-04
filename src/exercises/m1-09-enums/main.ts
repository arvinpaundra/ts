export const ExitCode = {
  Ok: 0,
  Usage: 64,
  Unavailable: 69,
  Config: 78
} as const
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode]

const NAMES = {
  0: "Ok",
  64: "Usage",
  69: "Unavailable",
  78: "Config"
} as const satisfies Record<ExitCode, keyof typeof ExitCode>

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
      return ExitCode.Unavailable
  }
}

export function nameOf(code: ExitCode): string {
  return NAMES[code]
}
