import { expect, test } from "bun:test"
import { run } from "./main.ts"

const bun = process.execPath

test("stdout, stderr and the exit code come back as one typed result", async () => {
  const result = await run([bun, "-e", "console.log('out'); console.error('err'); process.exit(4)"])
  expect(result).toEqual({ _tag: "Exited", code: 4, stdout: "out\n", stderr: "err\n" })
})

test("a non-zero exit is a result, not a throw", async () => {
  expect(await run(["sh", "-c", "exit 3"])).toEqual({ _tag: "Exited", code: 3, stdout: "", stderr: "" })
})

test("arguments are not parsed by a shell", async () => {
  const nasty = "x; echo pwned $HOME 'quoted' \"double\""
  const result = await run(["echo", nasty])
  expect(result).toEqual({ _tag: "Exited", code: 0, stdout: `${nasty}\n`, stderr: "" })
})

test("stdin is written and closed", async () => {
  const result = await run(["cat"], { stdin: "payload" })
  expect(result).toEqual({ _tag: "Exited", code: 0, stdout: "payload", stderr: "" })
})

test("env replaces the environment and cwd is honored", async () => {
  const result = await run([bun, "-e", "console.log(process.env.RELAY_MODE, process.env.HOME, process.cwd())"], {
    env: { RELAY_MODE: "test" },
    cwd: "/",
  })
  expect(result).toEqual({ _tag: "Exited", code: 0, stdout: "test undefined /\n", stderr: "" })
})

test("a child killed by someone else is Signaled", async () => {
  const result = await run(["sh", "-c", "kill -KILL $$"])
  expect(result).toEqual({ _tag: "Signaled", signal: "SIGKILL", stdout: "", stderr: "" })
})

test("the timeout kills the child and keeps the output written so far", async () => {
  const started = performance.now()
  const result = await run(["sh", "-c", "echo started; exec sleep 10"], { timeoutMs: 300 })
  expect(result).toEqual({ _tag: "TimedOut", afterMs: 300, stdout: "started\n", stderr: "" })
  expect(performance.now() - started < 3000).toBe(true)
})

test("a child that finishes before the timeout is not TimedOut", async () => {
  const result = await run(["echo", "quick"], { timeoutMs: 5000 })
  expect(result).toEqual({ _tag: "Exited", code: 0, stdout: "quick\n", stderr: "" })
})

test("a missing program is SpawnFailed, not a throw", async () => {
  const result = await run(["tsbox-no-such-program"])
  expect(result._tag).toBe("SpawnFailed")
})

test("large output does not deadlock the child", async () => {
  const result = await run([bun, "-e", "process.stdout.write('x'.repeat(300000)); process.stderr.write('y'.repeat(300000))"], {
    timeoutMs: 5000,
  })
  expect(result._tag).toBe("Exited")
  if (result._tag === "Exited") expect(result.stdout.length + result.stderr.length).toBe(600000)
})
