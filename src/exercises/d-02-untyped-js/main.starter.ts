import { parseHeader, sign, verify } from "./legacy-sig.js"
import insertJob from "./insert-job.sql" with { type: "text" }

export interface Delivery {
  readonly header: string
  readonly body: string
}

export function signBody(secret: string, body: string): string {
  return sign(secret, body, { algorithm: "sha256", encoding: "base64", prefix: false })
}

export function isAuthentic(secret: string, delivery: Delivery): boolean {
  const parsed = parseHeader(delivery.header)
  if (parsed === null) return false
  return verify(secret, delivery.body, `sha256=${parsed.signature}`)
}

export function verifyAsync(secret: string, body: string, signature: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    verify(secret, body, signature, (error, ok) => (error === null ? resolve(ok) : reject(error)))
  })
}

export const insertStatement: string = insertJob.trim()
