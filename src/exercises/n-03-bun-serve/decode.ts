
export type DecodeResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string }
export type Decoder<T> = (input: unknown, path: string) => DecodeResult<T>
export type Infer<D> = D extends Decoder<infer T> ? T : never

const fail = (path: string, expected: string): DecodeResult<never> => ({ ok: false, error: `${path}: expected ${expected}` })

export const string: Decoder<string> = (input, path) =>
  typeof input === "string" ? { ok: true, value: input } : fail(path, "string")

export const number: Decoder<number> = (input, path) =>
  typeof input === "number" && Number.isFinite(input) ? { ok: true, value: input } : fail(path, "number")

export function literal<const V extends string | number | boolean>(expected: V): Decoder<V> {
  return (input, path) => (input === expected ? { ok: true, value: expected } : fail(path, JSON.stringify(expected)))
}

export function array<T>(item: Decoder<T>): Decoder<T[]> {
  return (input, path) => {
    if (!Array.isArray(input)) return fail(path, "array")
    const out: T[] = []
    for (const [index, element] of input.entries()) {
      const r = item(element, `${path}[${index}]`)
      if (!r.ok) return r
      out.push(r.value)
    }
    return { ok: true, value: out }
  }
}

export function object<S extends Record<string, Decoder<unknown>>>(shape: S): Decoder<{ [K in keyof S]: Infer<S[K]> }>
export function object(shape: Record<string, Decoder<unknown>>): Decoder<Record<string, unknown>> {
  return (input, path) => {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return fail(path, "object")
    const out: Record<string, unknown> = {}
    for (const [key, field] of Object.entries(shape)) {
      const r = field(Object.hasOwn(input, key) ? Reflect.get(input, key) : undefined, `${path}.${key}`)
      if (!r.ok) return r
      out[key] = r.value
    }
    return { ok: true, value: out }
  }
}

export function union<const Ds extends readonly Decoder<unknown>[]>(...variants: Ds): Decoder<Infer<Ds[number]>>
export function union(...variants: readonly Decoder<unknown>[]): Decoder<unknown> {
  return (input, path) => {
    for (const variant of variants) {
      const r = variant(input, path)
      if (r.ok) return r
    }
    return { ok: false, error: `${path}: no variant matched` }
  }
}

export const webhookBody = object({
  delivery: string,
  items: array(object({ id: string, attempts: number })),
})

export type Webhook = Infer<typeof webhookBody>

export function parseJson<T>(text: string, decoder: Decoder<T>): DecodeResult<T> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, error: "body: not valid JSON" }
  }
  return decoder(json, "body")
}

export async function readText(request: Request, maxBytes: number): Promise<{ readonly ok: true; readonly text: string } | { readonly ok: false }> {
  const declared = Number(request.headers.get("content-length") ?? 0)
  if (declared > maxBytes) return { ok: false }
  if (request.body === null) return { ok: true, text: "" }
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request.body) {
    size += chunk.byteLength
    if (size > maxBytes) return { ok: false }
    chunks.push(chunk)
  }
  return { ok: true, text: new TextDecoder().decode(Buffer.concat(chunks)) }
}
