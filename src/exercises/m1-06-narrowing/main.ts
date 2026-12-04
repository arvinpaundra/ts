export interface TlsFiles {
  readonly cert: string
  readonly key: string
}

export type Auth = { readonly token: string } | { readonly user: string; readonly password: string }

export interface RawConfig {
  readonly port?: number | string
  readonly retries?: number | null
  readonly tls?: boolean | TlsFiles
  readonly auth?: Auth
}

export interface Config {
  readonly port: number
  readonly retries: number
  readonly tls: TlsFiles | "self-signed" | "off"
  readonly authHeader: string | null
}

const readPort = (port: number | string | undefined): number => {
  if (port === undefined) return 8080
  if (typeof port === "number") return port
  const n = Number(port.trim())
  if (port.trim() === "" || !Number.isInteger(n)) throw new Error(`port must be an integer, got ${port}`)
  return n
}

const readTls = (tls: boolean | TlsFiles | undefined): Config["tls"] => {
  if (typeof tls === "object") return tls
  return tls === true ? "self-signed" : "off"
}

const readAuth = (auth: Auth | undefined): string | null => {
  if (auth === undefined) return null
  if ("token" in auth) return `Bearer ${auth.token}`
  return `Basic ${btoa(`${auth.user}:${auth.password}`)}`
}

export function normalize(raw: RawConfig): Config {
  return {
    port: readPort(raw.port),
    retries: raw.retries ?? 3,
    tls: readTls(raw.tls),
    authHeader: readAuth(raw.auth)
  }
}
