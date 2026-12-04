// `tsbox pull alpine:3.20` talks to an OCI registry over HTTPS. The first draft trusted whatever came
// back: a mirror served a tampered layer, and a digest like "sha256:../../etc/x" became a file path.
// Build the pure parts, then `pull` on top of them. Everything arrives as `unknown` or text and is
// checked by hand; fixtures.ts holds a fake registry, so nothing here touches the network.
//
// Rules:
// - parseChallenge(header): a `Bearer realm="...",service="...",scope="..."` header. Values are quoted
//   and may contain commas. Errors: "not a Bearer challenge", "challenge has no realm".
// - decodeManifest(u): `mediaType` decides the shape. OCI and Docker index/list types give Index (with a
//   platform per entry, `variant` optional), OCI and Docker manifest types give Image (config + layers).
//   Digests must match sha256:<64 hex>. Errors name the first bad path, for example
//   "manifest.layers[1].digest: expected sha256 digest", "manifest: expected object",
//   'manifest.mediaType: unsupported "text/html"'.
// - pickPlatform(index, { os, architecture }): the descriptor for that platform, ignoring `variant`.
//   Error: "no manifest for linux/riscv64".
// - digestOf(bytes) is "sha256:<hex>". verifyDigest(bytes, expected) errors:
//   "unsupported digest algorithm: sha512", "malformed digest: <expected>",
//   "digest mismatch: expected <expected>, got <actual>".
// - blobPath(root, digest): `<root>/blobs/sha256/<hex>`; a digest that is not plain sha256:<64 hex>
//   is "malformed digest: <digest>" (never build a path from it).
// - pull(deps, ref, platform): GET https://<registry>/v2/<repository>/manifests/<tag>. On 401 read
//   WWW-Authenticate, GET the token from realm?service=...&scope=..., then retry with
//   `authorization: Bearer <token>` and keep using it. Choose the platform from an index and fetch
//   that manifest BY DIGEST, verified against the digest in the index. Then fetch config and layers
//   from /blobs/<digest>, skipping ones `store.has`, verifying each before `store.put`.
//   Errors: { _tag: "Auth" | "Http" | "Decode" | "Platform" | "Digest", message }.
//   Success: { manifestDigest (of the image manifest), fetched, cached } in config-then-layers order.
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

export interface Challenge {
  readonly realm: string
  readonly service: string | undefined
  readonly scope: string | undefined
}
export function parseChallenge(_header: string): Result<Challenge, string> {
  throw new Error("not implemented")
}

export interface Descriptor {
  readonly mediaType: string
  readonly digest: string
  readonly size: number
}
export interface Platform {
  readonly os: string
  readonly architecture: string
  readonly variant?: string
}
export type Manifest =
  | { readonly _tag: "Index"; readonly manifests: readonly (Descriptor & { readonly platform: Platform })[] }
  | { readonly _tag: "Image"; readonly config: Descriptor; readonly layers: readonly Descriptor[] }

export function decodeManifest(_u: unknown): Result<Manifest, string> {
  throw new Error("not implemented")
}

export function pickPlatform(
  _index: Extract<Manifest, { _tag: "Index" }>,
  _want: { readonly os: string; readonly architecture: string },
): Result<Descriptor, string> {
  throw new Error("not implemented")
}

export function digestOf(_bytes: Uint8Array): string {
  throw new Error("not implemented")
}
export function verifyDigest(_bytes: Uint8Array, _expected: string): Result<true, string> {
  throw new Error("not implemented")
}
export function blobPath(_root: string, _digest: string): Result<string, string> {
  throw new Error("not implemented")
}

export type FetchFn = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>
export interface BlobStore {
  has(digest: string): Promise<boolean>
  put(digest: string, bytes: Uint8Array): Promise<void>
}
export interface ImageRef {
  readonly registry: string
  readonly repository: string
  readonly tag: string
}
export interface PullError {
  readonly _tag: "Auth" | "Http" | "Decode" | "Platform" | "Digest"
  readonly message: string
}
export interface Pulled {
  readonly manifestDigest: string
  readonly fetched: readonly string[]
  readonly cached: readonly string[]
}

export async function pull(
  _deps: { readonly fetch: FetchFn; readonly store: BlobStore },
  _ref: ImageRef,
  _platform: { readonly os: string; readonly architecture: string },
): Promise<Result<Pulled, PullError>> {
  throw new Error("not implemented")
}
