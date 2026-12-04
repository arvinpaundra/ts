import { parseHeader, sign, verify, VERSION } from "./legacy-sig.js"

// @ts-expect-error: the secret is a string, not a number
sign(42, "body")

// @ts-expect-error: "md5" is not an algorithm legacy-sig supports
sign("secret", "body", { algorithm: "md5" })

// @ts-expect-error: sign returns a string, not a Buffer
export const buffer: Buffer = sign("secret", "body")

// @ts-expect-error: the callback receives (error, ok), so `ok` is a boolean, not a string
verify("secret", "body", "sig", (_error, ok: string) => {})

// @ts-expect-error: verify without a callback returns a boolean, not void
export const nothing: void = verify("secret", "body", "sig")

// @ts-expect-error: verify has no four-argument form with an options object
verify("secret", "body", "sig", { algorithm: "sha1" })

// @ts-expect-error: parseHeader can return null, so .timestamp needs a check first
export const t: number = parseHeader("t=1,v1=a").timestamp

// @ts-expect-error: VERSION is a string
export const major: number = VERSION
