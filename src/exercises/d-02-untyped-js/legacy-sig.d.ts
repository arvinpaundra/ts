export const VERSION: string

export type Algorithm = "sha256" | "sha1"
export type Encoding = "hex" | "base64"

export interface SignOptions {
  algorithm?: Algorithm
  encoding?: Encoding
  prefix?: boolean
}

export interface VerifyOptions {
  algorithm?: Algorithm
}

export type VerifyCallback = (error: Error | null, ok: boolean) => void

export function sign(secret: string, body: string, options?: SignOptions): string

export function verify(secret: string, body: string, signature: string): boolean
export function verify(secret: string, body: string, signature: string, callback: VerifyCallback): void
export function verify(
  secret: string,
  body: string,
  signature: string,
  options: VerifyOptions,
  callback: VerifyCallback
): void

export interface ParsedHeader {
  timestamp: number
  signature: string
}

export function parseHeader(header: string): ParsedHeader | null
