export interface Clock {
  now(): number
}

export function fakeClock(start = 0): Clock & { advance(ms: number): void } {
  let current = start
  return {
    now: () => current,
    advance(ms) {
      current += ms
    },
  }
}
