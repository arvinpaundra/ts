// legacy-sig.js is vendored JavaScript (read it first). This file is its first, lazy typing:
// every name exists and is `any`, so nothing is checked. Replace it with real types.
//
// Rules:
// - VERSION is a string.
// - sign(secret, body, options?) returns a string. options is an object with optional
//   algorithm ("sha256" | "sha1"), encoding ("hex" | "base64") and prefix (boolean).
// - verify has three call shapes, as three overloads:
//     verify(secret, body, signature): boolean
//     verify(secret, body, signature, callback): void
//     verify(secret, body, signature, options, callback): void
//   The callback receives (error: Error | null, ok: boolean). Only `algorithm` is allowed in
//   verify's options.
// - parseHeader(header) returns { timestamp: number; signature: string } or null.
// - Keep ES module syntax: named exports, no `export =`.

export const VERSION: any
export const sign: any
export const verify: any
export const parseHeader: any
