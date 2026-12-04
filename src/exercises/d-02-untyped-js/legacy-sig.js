import { createHmac, timingSafeEqual } from "node:crypto"

export const VERSION = "2.3.1"

export function sign(secret, body, options) {
  const opts = options || {}
  const algorithm = opts.algorithm || "sha256"
  const encoding = opts.encoding || "hex"
  const digest = createHmac(algorithm, secret).update(body).digest(encoding)
  return opts.prefix === false ? digest : algorithm + "=" + digest
}

export function verify(secret, body, signature, options, callback) {
  if (typeof options === "function") {
    callback = options
    options = undefined
  }
  const algorithm = (options && options.algorithm) || signature.split("=")[0]
  let ok
  try {
    const expected = Buffer.from(sign(secret, body, { ...options, algorithm }))
    const actual = Buffer.from(signature)
    ok = expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch (error) {
    if (callback) return void callback(error, false)
    throw error
  }
  if (callback) return void callback(null, ok)
  return ok
}

export function parseHeader(header) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")))
  if (!parts.t || !parts.v1) return null
  return { timestamp: Number(parts.t), signature: parts.v1 }
}
