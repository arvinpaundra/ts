// Relay's worker opens a database connection and takes a lock for every job. Both must be released
// when the job ends, in the reverse order of acquisition, even when the job throws. The starter closes
// things by hand, so a throw leaks them and the order is wrong. Use `using` and `await using`.
//
// Rules:
// - Every event is pushed to `log` as a string: `open <name>`, `close <name>`, `lock <key>`, `unlock <key>`.
// - openConnection(name, log, options) logs `open <name>` and returns a Connection (Disposable).
//   Disposing it logs `close <name>`. If options.failOnClose is true it then throws
//   Error(`close failed: <name>`).
// - acquireLock(key, log, busy) throws Error(`lock busy: <key>`) when key is in `busy`. Otherwise it logs
//   `lock <key>` and returns a Lock (AsyncDisposable). Disposing it logs `unlock <key>` after one await.
// - runJob(log, jobId, work, options) opens connection "db", then takes the lock for jobId, then logs
//   `run`, then returns work(connection). On every exit path the lock is released, then the connection
//   is closed. If work throws and a disposal throws too, the caller sees a SuppressedError.
// - lockAll(keys, log, busy) takes the locks in order and returns an AsyncDisposableStack that owns them.
//   Disposing the stack unlocks them in reverse order. If taking one fails, the locks already taken are
//   released and the error is thrown.

export type Log = string[]

export interface Connection {
  query(sql: string): string
  close(): void
}

export interface Lock {
  readonly key: string
  release(): Promise<void>
}

export interface ConnectionOptions {
  readonly failOnClose?: boolean
}

export function openConnection(name: string, log: Log, options: ConnectionOptions = {}): Connection {
  log.push(`open ${name}`)
  return {
    query: (sql) => `${name}: ${sql}`,
    close() {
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
    async release() {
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
  const connection = openConnection("db", log, options)
  const lock = await acquireLock(jobId, log)
  log.push("run")
  const result = work(connection)
  connection.close()
  await lock.release()
  return result
}

export async function lockAll(keys: readonly string[], log: Log, busy: readonly string[] = []): Promise<Lock[]> {
  const locks: Lock[] = []
  for (const key of keys) locks.push(await acquireLock(key, log, busy))
  return locks
}
