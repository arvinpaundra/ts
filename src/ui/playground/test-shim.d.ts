declare module "bun:test" {
  export function test(name: string, fn: () => void | Promise<void>): void
  export function expect<T>(actual: T): {
    toBe(expected: T): void
    toEqual(expected: T): void
    toThrow(message?: string): void
  }
}
