
declare const __RELAY_VERSION__: string
declare const __BUILD_TIME__: string

declare namespace NodeJS {
  interface ProcessEnv {
    RELAY_PORT?: string
    RELAY_LOG?: "debug" | "info" | "warn" | "error"
  }
}
