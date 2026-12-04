import { expect, test } from "bun:test"
import { AMD64, ARM64, CHALLENGE_HEADER, IMAGE_JSON, INDEX_JSON, REGISTRY, REPOSITORY, TAG, fakeRegistry } from "./fixtures.ts"
import { blobPath, decodeManifest, digestOf, parseChallenge, pickPlatform, pull, verifyDigest } from "./main.ts"
import type { BlobStore } from "./main.ts"

function memoryStore(initial: readonly string[] = []) {
  const blobs = new Map<string, Uint8Array>(initial.map((d) => [d, new Uint8Array()]))
  const store: BlobStore & { blobs: typeof blobs } = {
    blobs,
    has: async (digest) => blobs.has(digest),
    put: async (digest, bytes) => void blobs.set(digest, bytes),
  }
  return store
}
const ref = { registry: REGISTRY, repository: REPOSITORY, tag: TAG }
const arm64 = { os: "linux", architecture: "arm64" }

test("parseChallenge reads realm, service and scope, even with commas inside quotes", () => {
  expect(parseChallenge(CHALLENGE_HEADER)).toEqual({
    ok: true,
    value: { realm: `https://auth.${REGISTRY}/token`, service: REGISTRY, scope: `repository:${REPOSITORY}:pull` },
  })
  const multi = parseChallenge('Bearer realm="https://a/token",scope="repository:x:pull,push"')
  expect(multi).toEqual({ ok: true, value: { realm: "https://a/token", service: undefined, scope: "repository:x:pull,push" } })
})

test("parseChallenge rejects Basic challenges and a missing realm", () => {
  expect(parseChallenge('Basic realm="registry"')).toEqual({ ok: false, error: "not a Bearer challenge" })
  expect(parseChallenge('Bearer service="registry.test"')).toEqual({ ok: false, error: "challenge has no realm" })
})

test("decodeManifest tells an index from an image by mediaType", () => {
  const index = decodeManifest(INDEX_JSON)
  expect(index.ok && index.value._tag).toBe("Index")
  if (index.ok && index.value._tag === "Index") {
    expect(index.value.manifests.length).toBe(3)
    expect(index.value.manifests[1]?.platform).toEqual({ os: "linux", architecture: "arm64", variant: "v8" })
    expect(index.value.manifests[0]?.platform).toEqual({ os: "linux", architecture: "amd64" })
  }
  const image = decodeManifest(IMAGE_JSON)
  expect(image.ok && image.value._tag).toBe("Image")
  if (image.ok && image.value._tag === "Image") {
    expect(image.value.config.digest).toBe(ARM64.config.digest)
    expect(image.value.layers.map((l) => l.digest)).toEqual(ARM64.layers.map((l) => l.digest))
  }
})

test("decodeManifest accepts the Docker media types too", () => {
  const docker = { ...(IMAGE_JSON as object), mediaType: "application/vnd.docker.distribution.manifest.v2+json" }
  const result = decodeManifest(docker)
  expect(result.ok && result.value._tag).toBe("Image")
})

test("decodeManifest reports the path of the first bad field", () => {
  expect(decodeManifest("nope")).toEqual({ ok: false, error: "manifest: expected object" })
  expect(decodeManifest({ mediaType: "text/html" })).toEqual({ ok: false, error: 'manifest.mediaType: unsupported "text/html"' })
  const badLayer = {
    ...(IMAGE_JSON as object),
    layers: [(IMAGE_JSON as { layers: unknown[] }).layers[0], { mediaType: "x", digest: "sha256:zz", size: 1 }],
  }
  expect(decodeManifest(badLayer)).toEqual({ ok: false, error: "manifest.layers[1].digest: expected sha256 digest" })
  const badPlatform = {
    ...(INDEX_JSON as object),
    manifests: [{ mediaType: "x", digest: AMD64.manifest.digest, size: 1, platform: { os: "linux" } }],
  }
  expect(decodeManifest(badPlatform)).toEqual({ ok: false, error: "manifest.manifests[0].platform.architecture: expected string" })
})

test("pickPlatform finds linux/arm64 and skips the attestation entry", () => {
  const index = decodeManifest(INDEX_JSON)
  if (!index.ok || index.value._tag !== "Index") throw new Error("fixture must decode")
  const picked = pickPlatform(index.value, arm64)
  expect(picked.ok && picked.value.digest).toBe(ARM64.manifest.digest)
  const amd = pickPlatform(index.value, { os: "linux", architecture: "amd64" })
  expect(amd.ok && amd.value.digest).toBe(AMD64.manifest.digest)
  expect(pickPlatform(index.value, { os: "linux", architecture: "riscv64" })).toEqual({
    ok: false,
    error: "no manifest for linux/riscv64",
  })
  expect(pickPlatform(index.value, { os: "unknown", architecture: "arm64" }).ok).toBe(false)
})

test("verifyDigest accepts the right bytes and names the problem otherwise", () => {
  const bytes = new TextEncoder().encode("hello")
  const digest = digestOf(bytes)
  expect(digest).toBe("sha256:2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824")
  expect(verifyDigest(bytes, digest)).toEqual({ ok: true, value: true })
  const bad = verifyDigest(new TextEncoder().encode("hellp"), digest)
  expect(bad.ok).toBe(false)
  if (!bad.ok) expect(bad.error.startsWith(`digest mismatch: expected ${digest}, got sha256:`)).toBe(true)
  expect(verifyDigest(bytes, "sha512:abcd")).toEqual({ ok: false, error: "unsupported digest algorithm: sha512" })
  expect(verifyDigest(bytes, "sha256:abcd")).toEqual({ ok: false, error: "malformed digest: sha256:abcd" })
})

test("blobPath is content-addressed and refuses path tricks", () => {
  const hex = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
  expect(blobPath("/var/tsbox", `sha256:${hex}`)).toEqual({ ok: true, value: `/var/tsbox/blobs/sha256/${hex}` })
  expect(blobPath("/var/tsbox", "sha256:../../../etc/passwd")).toEqual({ ok: false, error: "malformed digest: sha256:../../../etc/passwd" })
})

test("pull does the token dance once, picks arm64, and stores config and layers", async () => {
  const registry = fakeRegistry()
  const store = memoryStore()
  const result = await pull({ fetch: registry.fetch, store }, ref, arm64)
  expect(result).toEqual({
    ok: true,
    value: {
      manifestDigest: ARM64.manifest.digest,
      fetched: [ARM64.config.digest, ...ARM64.layers.map((l) => l.digest)],
      cached: [],
    },
  })
  expect([...store.blobs.keys()].sort()).toEqual([ARM64.config.digest, ...ARM64.layers.map((l) => l.digest)].sort())
  expect(store.blobs.get(ARM64.layers[0]?.digest ?? "")).toEqual(ARM64.layers[0]?.bytes)

  const urls = registry.requests.map((r) => `${r.authorized ? "auth" : "anon"} ${r.url.replace(`https://`, "")}`)
  expect(urls[0]).toBe(`anon ${REGISTRY}/v2/${REPOSITORY}/manifests/${TAG}`)
  expect(urls[1]).toBe(`anon auth.${REGISTRY}/token?service=${REGISTRY}&scope=repository%3A${encodeURIComponent(REPOSITORY)}%3Apull`)
  expect(urls[2]).toBe(`auth ${REGISTRY}/v2/${REPOSITORY}/manifests/${TAG}`)
  expect(urls.length).toBe(2 + 1 + 1 + 3)
  expect(urls.slice(3).every((u) => u.startsWith("auth "))).toBe(true)
})

test("pull skips blobs the store already has", async () => {
  const store = memoryStore([ARM64.layers[0]?.digest ?? ""])
  const result = await pull({ fetch: fakeRegistry().fetch, store }, ref, arm64)
  expect(result.ok && result.value.cached).toEqual([ARM64.layers[0]?.digest ?? ""])
  expect(result.ok && result.value.fetched.length).toBe(2)
})

test("pull refuses a blob whose bytes do not match its digest and stores nothing for it", async () => {
  const bad = ARM64.layers[1]?.digest ?? ""
  const store = memoryStore()
  const result = await pull({ fetch: fakeRegistry({ corrupt: bad }).fetch, store }, ref, arm64)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error._tag).toBe("Digest")
    expect(result.error.message.startsWith(`digest mismatch: expected ${bad}`)).toBe(true)
  }
  expect(store.blobs.has(bad)).toBe(false)
})

test("pull verifies the platform manifest against the digest in the index", async () => {
  const registry = fakeRegistry({ corrupt: ARM64.manifest.digest })
  const result = await pull({ fetch: registry.fetch, store: memoryStore() }, ref, arm64)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error._tag).toBe("Digest")
})

test("pull reports a missing platform and a missing tag", async () => {
  const noPlatform = await pull({ fetch: fakeRegistry().fetch, store: memoryStore() }, ref, { os: "linux", architecture: "s390x" })
  expect(noPlatform).toEqual({ ok: false, error: { _tag: "Platform", message: "no manifest for linux/s390x" } })
  const noTag = await pull({ fetch: fakeRegistry().fetch, store: memoryStore() }, { ...ref, tag: "nope" }, arm64)
  expect(noTag.ok).toBe(false)
  if (!noTag.ok) expect(noTag.error._tag).toBe("Http")
})
