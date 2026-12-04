
export type Log = string[]

export interface Connection extends Disposable {
  query(sql: string): string
}

export interface Lock extends AsyncDisposable {
  readonly key: string
}

export interface ConnectionOptions {
  readonly failOnClose?: boolean
}

export function openConnection(name: string, log: Log, options: ConnectionOptions = {}): Connection {
  log.push(`open ${name}`)
  return {
    query: (sql) => `${name}: ${sql}`,
    [Symbol.dispose]() {
      log.push(`close ${name}`)
      if (options.failOnClose) throw new Error(`close failed: ${name}`)
    },
  }
}

export async function acquireLock(key: string, log: Log, busy: readonly string[] = []): Promise<Lock> {
  if (busy.includes(key)) throw new Error(`lock busy: ${key}`)
  log.push(`lock ${key}`)
  return {
    key,
    async [Symbol.asyncDispose]() {
      await Promise.resolve()
      log.push(`unlock ${key}`)
    },
  }
}

export async function runJob(
  log: Log,
  jobId: string,
  work: (connection: Connection) => string,
  options: ConnectionOptions = {},
): Promise<string> {
  using connection = openConnection("db", log, options)
  await using _lock = await acquireLock(jobId, log)
  log.push("run")
  return work(connection)
}

export async function lockAll(keys: readonly string[], log: Log, busy: readonly string[] = []): Promise<AsyncDisposableStack> {
  await using stack = new AsyncDisposableStack()
  for (const key of keys) stack.use(await acquireLock(key, log, busy))
  return stack.move()
}
