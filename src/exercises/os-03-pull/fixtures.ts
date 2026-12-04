const encoder = new TextEncoder()

function sha256(bytes: Uint8Array): string {
  return `sha256:${new Bun.CryptoHasher("sha256").update(bytes).digest("hex")}`
}

export const REGISTRY = "registry.test"
export const REPOSITORY = "library/alpine"
export const TAG = "3.20"
export const TOKEN = "t0k3n"

export const OCI_INDEX = "application/vnd.oci.image.index.v1+json"
export const OCI_MANIFEST = "application/vnd.oci.image.manifest.v1+json"

export const CHALLENGE_HEADER = `Bearer realm="https://auth.${REGISTRY}/token",service="${REGISTRY}",scope="repository:${REPOSITORY}:pull"`

export interface Blob {
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly digest: string
}

function blob(text: string): Blob {
  const bytes = encoder.encode(text)
  return { bytes, digest: sha256(bytes) }
}

function image(architecture: string) {
  const config = blob(JSON.stringify({ architecture, os: "linux", rootfs: { type: "layers" } }))
  const layers = [blob(`${architecture}: base layer`), blob(`${architecture}: app layer`)]
  const manifest = blob(
    JSON.stringify({
      schemaVersion: 2,
      mediaType: OCI_MANIFEST,
      config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: config.digest, size: config.bytes.length },
      layers: layers.map((l) => ({
        mediaType: "application/vnd.oci.image.layer.v1.tar+gzip",
        digest: l.digest,
        size: l.bytes.length,
      })),
    }),
  )
  return { config, layers, manifest }
}

export const AMD64 = image("amd64")
export const ARM64 = image("arm64")

export const INDEX_JSON: unknown = {
  schemaVersion: 2,
  mediaType: OCI_INDEX,
  manifests: [
    { mediaType: OCI_MANIFEST, digest: AMD64.manifest.digest, size: AMD64.manifest.bytes.length, platform: { architecture: "amd64", os: "linux" } },
    { mediaType: OCI_MANIFEST, digest: ARM64.manifest.digest, size: ARM64.manifest.bytes.length, platform: { architecture: "arm64", os: "linux", variant: "v8" } },
    { mediaType: OCI_MANIFEST, digest: sha256(encoder.encode("attestation")), size: 11, platform: { architecture: "unknown", os: "unknown" } },
  ],
}
export const INDEX_BYTES = encoder.encode(JSON.stringify(INDEX_JSON))
export const INDEX_DIGEST = sha256(INDEX_BYTES)

export const IMAGE_JSON: unknown = JSON.parse(new TextDecoder().decode(ARM64.manifest.bytes))

export interface RegistryRequest {
  readonly url: string
  readonly authorized: boolean
}

export function fakeRegistry(options: { readonly corrupt?: string } = {}) {
  const requests: RegistryRequest[] = []
  const blobs = new Map<string, Uint8Array<ArrayBuffer>>()
  for (const img of [AMD64, ARM64]) {
    for (const b of [img.config, ...img.layers]) blobs.set(b.digest, b.bytes)
    blobs.set(img.manifest.digest, img.manifest.bytes)
  }

  const fetchFn = async (url: string, init?: { headers?: Record<string, string> }): Promise<Response> => {
    const authorized = init?.headers?.["authorization"] === `Bearer ${TOKEN}`
    requests.push({ url, authorized })
    const u = new URL(url)

    if (u.hostname === `auth.${REGISTRY}`) {
      const ok = u.searchParams.get("service") === REGISTRY && u.searchParams.get("scope") === `repository:${REPOSITORY}:pull`
      return ok ? Response.json({ token: TOKEN, expires_in: 300 }) : new Response("bad scope", { status: 400 })
    }
    if (!authorized) {
      return new Response("unauthorized", { status: 401, headers: { "www-authenticate": CHALLENGE_HEADER } })
    }
    const prefix = `/v2/${REPOSITORY}/`
    if (!u.pathname.startsWith(prefix)) return new Response("not found", { status: 404 })
    const [kind, ref = ""] = u.pathname.slice(prefix.length).split("/")
    if (kind === "manifests" && ref === TAG) {
      return new Response(INDEX_BYTES, { headers: { "content-type": OCI_INDEX, "docker-content-digest": INDEX_DIGEST } })
    }
    const bytes = blobs.get(ref)
    if (bytes === undefined) return new Response("not found", { status: 404 })
    if (ref === options.corrupt) return new Response(encoder.encode("tampered"))
    return new Response(bytes)
  }
  return { fetch: fetchFn, requests }
}
