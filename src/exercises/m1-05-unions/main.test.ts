import { expect, test } from "bun:test"
import { explain, pick, type Spec } from "./main.ts"

const port: Spec = { key: "port", variable: "PORT", flag: "--port", fallback: "8080" }

test("the default when nothing is set", () => expect(explain(pick({ env: {}, flags: {} }, port))).toBe("port = 8080 (default)"))
test("the environment over the default", () =>
  expect(explain(pick({ env: { PORT: "3000" }, flags: {} }, port))).toBe("port = 3000 (env PORT)"))
test("the flag over the environment", () =>
  expect(explain(pick({ env: { PORT: "3000" }, flags: { "--port": "9000" } }, port))).toBe("port = 9000 (flag --port)"))
