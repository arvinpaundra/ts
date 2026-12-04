// Relay fans an event out to hundreds of targets. Starting every request at once exhausts sockets and
// hammers the slow targets. Cap how many run at the same time.
//
// Rules:
// - new Semaphore(limit) allows at most `limit` holders at once. limit must be an integer of at least 1,
//   otherwise the constructor throws Error("limit must be at least 1").
// - acquire() resolves with a release function. When all slots are taken it waits, and waiters are
//   served first come, first served. release() frees the slot once: calling it again does nothing.
// - run(task) acquires, awaits task(), and always releases, even when task rejects.
// - `inFlight` is the number of slots taken, `waiting` the number of callers queued.
// - mapLimit(items, limit, fn) calls fn(item, index) with at most `limit` calls in flight, and
//   resolves with the results in INPUT order, however the calls finish. It starts a new call the
//   moment one finishes. If fn rejects, mapLimit rejects with that error and starts no further items.
//   An invalid limit rejects with Error("limit must be at least 1").
// - KeyedLimiter runs tasks with at most `limitPerKey` in flight PER KEY. Different keys never wait
//   for each other.

export class Semaphore {
  constructor(readonly limit: number) {}

  get inFlight(): number {
    return 0
  }

  get waiting(): number {
    return 0
  }

  async acquire(): Promise<() => void> {
    return () => {}
  }

  run<T>(task: () => Promise<T>): Promise<T> {
    return task()
  }
}

export function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  return Promise.all(items.map(fn))
}

export class KeyedLimiter {
  constructor(readonly limitPerKey: number) {}

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    return task()
  }
}
