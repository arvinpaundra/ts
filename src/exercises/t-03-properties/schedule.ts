export type Backoff = (attempt: number, baseMs: number, capMs: number) => number

export const backoff: Backoff = (attempt, baseMs, capMs) => Math.min(capMs, baseMs * 2 ** attempt)
