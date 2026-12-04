import type { Clock } from "./clock.ts"

export interface Bucket {
  tryTake(): boolean
}
export interface BucketOptions {
  readonly capacity: number
  readonly refillPerSec: number
  readonly clock: Clock
}
export type MakeBucket = (options: BucketOptions) => Bucket

export const makeBucket: MakeBucket = ({ capacity, refillPerSec, clock }) => {
  let tokens = capacity
  let last = clock.now()
  return {
    tryTake() {
      const now = clock.now()
      tokens = Math.min(capacity, tokens + ((now - last) / 1000) * refillPerSec)
      last = now
      if (tokens < 1) return false
      tokens -= 1
      return true
    },
  }
}
