export type HostPort = readonly [host: string, port: number]
export type Flag = readonly [flag: string, value: string]

export function parseHostPort(raw: string): HostPort {
  const parts = raw.split(":")
  const [host, port] = parts
  if (parts.length !== 2 || host === undefined || host === "" || port === undefined || !/^\d+$/.test(port)) {
    throw new Error(`expected host:port, got ${raw}`)
  }
  return [host, Number(port)]
}

export function parseFlags(argv: readonly string[]): readonly Flag[] {
  const pairs: Flag[] = []
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (flag === undefined || !flag.startsWith("--")) throw new Error(`expected a --flag, got ${flag}`)
    if (value === undefined) throw new Error(`${flag} needs a value`)
    pairs.push([flag, value])
  }
  return pairs
}
