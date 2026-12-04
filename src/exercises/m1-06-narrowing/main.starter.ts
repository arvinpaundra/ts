// Relay can also read relay.json. People write it by hand, so one setting arrives in several forms.
// normalize turns every form into one. tsc reports errors. Fix them, then make the tests pass.
//
// Rules:
// - port: a number is used as is. A string is trimmed and must be an integer, else it throws:
//   port must be an integer, got <raw>. Missing means 8080.
// - retries: a number is used as is (0 means "never retry"). null or missing means 3.
// - tls: true means "self-signed". false or missing means "off". An object gives the files.
// - auth: { token } becomes "Bearer <token>". { user, password } becomes "Basic " + btoa("user:password").
//   Missing means null.

export interface TlsFiles {
  readonly cert: string
  readonly key: string
}

export interface RawConfig {
  readonly port?: number | string
  readonly retries?: number | null
  readonly tls?: boolean | TlsFiles
  readonly auth?: { readonly token: string } | { readonly user: string; readonly password: string }
}

export interface Config {
  readonly port: number
  readonly retries: number
  readonly tls: TlsFiles | "self-signed" | "off"
  readonly authHeader: string | null
}

export function normalize(raw: RawConfig): Config {
  return {
    port: raw.port ? Number(raw.port.trim()) : 8080,
    retries: raw.retries || 3,
    tls: raw.tls ? raw.tls : "off",
    authHeader: raw.auth ? `Bearer ${raw.auth.token}` : null
  }
}
