// Relay's command line: relay --port 8080 --queue localhost:6379
// Fix the type errors, then make the tests pass.
//
// Rules:
// - parseFlags turns argv into [flag, value] pairs and never changes the array it is given.
//   A flag must start with "--" and must have a value after it.
// - parseHostPort reads "host:port". The port must be digits. Anything else throws:
//   expected host:port, got <raw>
// - Neither result can be changed by the caller.

export type HostPort = [string, number]

export function parseHostPort(raw: string): HostPort {
  const [host, port] = raw.split(":")
  return [host, Number(port)]
}

export function parseFlags(argv: readonly string[]): [string, string][] {
  const pairs: [string, string][] = []
  while (argv.length > 0) {
    const flag = argv.shift()
    const value = argv.shift()
    pairs.push([flag, value])
  }
  return pairs
}
