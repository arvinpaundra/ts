// Relay's bundler replaces two names at build time:
//   bun build --define __RELAY_VERSION__='"1.4.0"' --define __BUILD_TIME__='"2026-03-01T09:00:00Z"'
// and the deploy script sets two environment variables.
//
// Declare them so main.ts and misuse.ts type-check. Rules:
// - __RELAY_VERSION__ and __BUILD_TIME__ are global constants of type string.
// - process.env.RELAY_PORT is `string | undefined`.
// - process.env.RELAY_LOG is `"debug" | "info" | "warn" | "error" | undefined`.
// - Keep this file a script (no import or export), or the top-level declarations stop being global.
