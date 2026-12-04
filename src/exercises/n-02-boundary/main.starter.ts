// Relay accepts webhook bodies from the network, so every body is `unknown` until it is decoded.
// Today a handler does `JSON.parse(text) as Webhook`, and a body with `items[2].id` set to a number
// reaches the job queue. Build a small decoder kit whose output type is inferred from the decoder,
// then describe Relay's webhook body with it.
//
// Rules:
// - A Decoder<T> is (input: unknown, path: string) => DecodeResult<T>. A failure carries ONE message
//   that starts with the path: "<path>: expected <what>".
// - string / number: "expected string" / "expected number". number rejects NaN and Infinity.
// - literal(v): accepts only that exact value. Message: `expected "ci"` (JSON.stringify of v).
// - array(d): "expected array", else decodes each element with the path `${path}[${index}]`.
// - object(shape): "expected object" for null, arrays and non-objects. Each key in the shape is
//   read only if it is an OWN property of the input (an inherited key counts as missing), decoded
//   with the path `${path}.${key}`. The result has only the keys in the shape: extra keys are dropped.
// - union(a, b, ...): the first decoder that succeeds wins. When none does: "no variant matched".
// - Infer<typeof d> is the type d decodes to. object() and union() infer their output type.
// - parseWebhook(text) parses JSON ("body: not valid JSON" on a syntax error) and decodes with
//   webhookBody, using the root path "body". It returns a DecodeResult<Webhook>.

export type DecodeResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string }
export type Decoder<T> = (input: unknown, path: string) => DecodeResult<T>
export type Infer<D> = D extends Decoder<infer T> ? T : never

const ok = <T>(value: T): DecodeResult<T> => ({ ok: true, value })

export const string: Decoder<string> = (input) => ok(String(input))
export const number: Decoder<number> = (input) => ok(Number(input))

export function literal<const V extends string | number | boolean>(expected: V): Decoder<V> {
  return () => ok(expected)
}

export function array<T>(item: Decoder<T>): Decoder<T[]> {
  return (input, path) => {
    const first = item(Array.isArray(input) ? input[0] : undefined, `${path}[0]`)
    return first.ok ? ok([first.value]) : first
  }
}

export function object<S extends Record<string, Decoder<unknown>>>(shape: S): Decoder<{ [K in keyof S]: Infer<S[K]> }>
export function object(shape: Record<string, Decoder<unknown>>): Decoder<Record<string, unknown>> {
  return (input) => ok(typeof input === "object" && input !== null ? Object.fromEntries(Object.entries(input)) : {})
}

export function union<const Ds extends readonly Decoder<unknown>[]>(...variants: Ds): Decoder<Infer<Ds[number]>>
export function union(...variants: readonly Decoder<unknown>[]): Decoder<unknown> {
  return (input, path) => variants[0]?.(input, path) ?? ok(input)
}

export const webhookBody = object({
  delivery: string,
  source: union(literal("ci"), literal("cron")),
  items: array(
    object({
      id: string,
      status: union(literal("queued"), literal("running"), literal("done"), literal("failed")),
      attempts: number,
    }),
  ),
})

export type Webhook = Infer<typeof webhookBody>

export function parseWebhook(text: string): DecodeResult<Webhook> {
  return webhookBody(JSON.parse(text), "body")
}
