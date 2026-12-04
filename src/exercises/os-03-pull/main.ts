export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

export interface Challenge {
  readonly realm: string
  readonly service: string | undefined
  readonly scope: string | undefined
}

export function parseChallenge(header: string): Result<Challenge, string> {
  const match = /^Bearer\s+(.*)$/i.exec(header.trim())
  if (match === null) return err("not a Bearer challenge")
  const params = new Map<string, string>()
  for (const [, key, value] of (match[1] ?? "").matchAll(/(\w+)="([^"]*)"/g)) {
    if (key !== undefined && value !== undefined) params.set(key, value)
  }
  const realm = params.get("realm")
  if (realm === undefined) return err("challenge has no realm")
  return ok({ realm, service: params.get("service"), scope: params.get("scope") })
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

const INDEX_TYPES = ["application/vnd.oci.image.index.v1+json", "application/vnd.docker.distribution.manifest.list.v2+json"]
const IMAGE_TYPES = ["application/vnd.oci.image.manifest.v1+json", "application/vnd.docker.distribution.manifest.v2+json"]
const DIGEST = /^sha256:[0-9a-f]{64}$/

function isRecord(u: unknown): u is Record<string, unknown> {
  return typeof u === "object" && u !== null && !Array.isArray(u)
}

function field<T>(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  check: (v: unknown) => v is T,
  expected: string,
): Result<T, string> {
  const value = obj[key]
  return check(value) ? ok(value) : err(`${path}.${key}: expected ${expected}`)
}
const isString = (v: unknown): v is string => typeof v === "string"
const isSize = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0
const isDigest = (v: unknown): v is string => typeof v === "string" && DIGEST.test(v)

function decodeDescriptor(u: unknown, path: string): Result<Descriptor, string> {
  if (!isRecord(u)) return err(`${path}: expected object`)
  const mediaType = field(u, "mediaType", path, isString, "string")
  if (!mediaType.ok) return mediaType
  const digest = field(u, "digest", path, isDigest, "sha256 digest")
  if (!digest.ok) return digest
  const size = field(u, "size", path, isSize, "non-negative integer")
  if (!size.ok) return size
  return ok({ mediaType: mediaType.value, digest: digest.value, size: size.value })
}

function decodePlatform(u: unknown, path: string): Result<Platform, string> {
  if (!isRecord(u)) return err(`${path}: expected object`)
  const os = field(u, "os", path, isString, "string")
  if (!os.ok) return os
  const architecture = field(u, "architecture", path, isString, "string")
  if (!architecture.ok) return architecture
  const variant = u["variant"]
  if (variant === undefined) return ok({ os: os.value, architecture: architecture.value })
  if (!isString(variant)) return err(`${path}.variant: expected string`)
  return ok({ os: os.value, architecture: architecture.value, variant })
}

function decodeAll<T>(items: readonly unknown[], path: string, one: (u: unknown, p: string) => Result<T, string>): Result<T[], string> {
  const out: T[] = []
  for (const [i, item] of items.entries()) {
    const decoded = one(item, `${path}[${i}]`)
    if (!decoded.ok) return decoded
    out.push(decoded.value)
  }
  return ok(out)
}

export function decodeManifest(u: unknown): Result<Manifest, string> {
  if (!isRecord(u)) return err("manifest: expected object")
  const mediaType = field(u, "mediaType", "manifest", isString, "string")
  if (!mediaType.ok) return mediaType

  if (INDEX_TYPES.includes(mediaType.value)) {
    const list = field(u, "manifests", "manifest", Array.isArray, "array")
    if (!list.ok) return list
    const entries = decodeAll(list.value, "manifest.manifests", (entry, path) => {
      const descriptor = decodeDescriptor(entry, path)
      if (!descriptor.ok) return descriptor
      const platform = decodePlatform(isRecord(entry) ? entry["platform"] : undefined, `${path}.platform`)
      if (!platform.ok) return platform
      return ok({ ...descriptor.value, platform: platform.value })
    })
    return entries.ok ? ok({ _tag: "Index", manifests: entries.value }) : entries
  }

  if (IMAGE_TYPES.includes(mediaType.value)) {
    const config = decodeDescriptor(u["config"], "manifest.config")
    if (!config.ok) return config
    const list = field(u, "layers", "manifest", Array.isArray, "array")
    if (!list.ok) return list
    const layers = decodeAll(list.value, "manifest.layers", decodeDescriptor)
    return layers.ok ? ok({ _tag: "Image", config: config.value, layers: layers.value }) : layers
  }

  return err(`manifest.mediaType: unsupported "${mediaType.value}"`)
}

export function pickPlatform(
  index: Extract<Manifest, { _tag: "Index" }>,
  want: { readonly os: string; readonly architecture: string },
): Result<Descriptor, string> {
  const found = index.manifests.find((m) => m.platform.os === want.os && m.platform.architecture === want.architecture)
  if (found === undefined) return err(`no manifest for ${want.os}/${want.architecture}`)
  return ok({ mediaType: found.mediaType, digest: found.digest, size: found.size })
}

export function digestOf(bytes: Uint8Array): string {
  return `sha256:${new Bun.CryptoHasher("sha256").update(bytes).digest("hex")}`
}

export function verifyDigest(bytes: Uint8Array, expected: string): Result<true, string> {
  const algorithm = expected.split(":")[0] ?? ""
  if (algorithm !== "sha256") return err(`unsupported digest algorithm: ${algorithm}`)
  if (!DIGEST.test(expected)) return err(`malformed digest: ${expected}`)
  const actual = digestOf(bytes)
  return actual === expected ? ok(true) : err(`digest mismatch: expected ${expected}, got ${actual}`)
}

export function blobPath(root: string, digest: string): Result<string, string> {
  if (!DIGEST.test(digest)) return err(`malformed digest: ${digest}`)
  return ok(`${root}/blobs/sha256/${digest.slice("sha256:".length)}`)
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

const ACCEPT = [...INDEX_TYPES, ...IMAGE_TYPES].join(", ")
const fail = (_tag: PullError["_tag"], message: string): Result<never, PullError> => err({ _tag, message })

export async function pull(
  deps: { readonly fetch: FetchFn; readonly store: BlobStore },
  ref: ImageRef,
  platform: { readonly os: string; readonly architecture: string },
): Promise<Result<Pulled, PullError>> {
  let token: string | undefined
  const base = `https://${ref.registry}/v2/${ref.repository}`

  const request = (url: string, accept: string) =>
    deps.fetch(url, { headers: { accept, ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) } })

  async function get(url: string, accept: string): Promise<Result<Uint8Array, PullError>> {
    let response = await request(url, accept)
    if (response.status === 401 && token === undefined) {
      const challenge = parseChallenge(response.headers.get("www-authenticate") ?? "")
      if (!challenge.ok) return fail("Auth", challenge.error)
      const tokenUrl = new URL(challenge.value.realm)
      if (challenge.value.service !== undefined) tokenUrl.searchParams.set("service", challenge.value.service)
      if (challenge.value.scope !== undefined) tokenUrl.searchParams.set("scope", challenge.value.scope)
      const tokenResponse = await deps.fetch(tokenUrl.toString())
      if (!tokenResponse.ok) return fail("Auth", `token endpoint answered ${tokenResponse.status}`)
      const body: unknown = await tokenResponse.json()
      const granted = isRecord(body) ? (body["token"] ?? body["access_token"]) : undefined
      if (!isString(granted)) return fail("Auth", "token response has no token")
      token = granted
      response = await request(url, accept)
    }
    if (!response.ok) return fail("Http", `${response.status} for ${url}`)
    return ok(new Uint8Array(await response.arrayBuffer()))
  }

  async function manifestAt(reference: string, pinned: string | undefined): Promise<Result<{ manifest: Manifest; digest: string }, PullError>> {
    const bytes = await get(`${base}/manifests/${reference}`, ACCEPT)
    if (!bytes.ok) return bytes
    if (pinned !== undefined) {
      const verified = verifyDigest(bytes.value, pinned)
      if (!verified.ok) return fail("Digest", verified.error)
    }
    let json: unknown
    try {
      json = JSON.parse(new TextDecoder().decode(bytes.value))
    } catch {
      return fail("Decode", "manifest is not JSON")
    }
    const manifest = decodeManifest(json)
    if (!manifest.ok) return fail("Decode", manifest.error)
    return ok({ manifest: manifest.value, digest: digestOf(bytes.value) })
  }

  const top = await manifestAt(ref.tag, undefined)
  if (!top.ok) return top
  let { manifest, digest } = top.value

  if (manifest._tag === "Index") {
    const chosen = pickPlatform(manifest, platform)
    if (!chosen.ok) return fail("Platform", chosen.error)
    const picked = await manifestAt(chosen.value.digest, chosen.value.digest)
    if (!picked.ok) return picked
    ;({ manifest, digest } = picked.value)
  }
  if (manifest._tag !== "Image") return fail("Decode", "index points at another index")

  const fetched: string[] = []
  const cached: string[] = []
  for (const descriptor of [manifest.config, ...manifest.layers]) {
    if (await deps.store.has(descriptor.digest)) {
      cached.push(descriptor.digest)
      continue
    }
    const bytes = await get(`${base}/blobs/${descriptor.digest}`, "application/octet-stream")
    if (!bytes.ok) return bytes
    const verified = verifyDigest(bytes.value, descriptor.digest)
    if (!verified.ok) return fail("Digest", verified.error)
    await deps.store.put(descriptor.digest, bytes.value)
    fetched.push(descriptor.digest)
  }
  return ok({ manifestDigest: digest, fetched, cached })
}
