import { expect, test } from "bun:test"
import {
  ErrorCode,
  RpcFailure,
  createClient,
  decodeResponse,
  dispatch,
  encodeRequest,
  lines,
  serve,
} from "./main.ts"
import type { ContainerInfo, Handlers, Methods, RpcClient, RpcError } from "./main.ts"
import { duplexPair } from "./pipe.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false
type Expect<T extends true> = T

const containers: readonly ContainerInfo[] = [
  { id: "web", status: "running" },
  { id: "job", status: "exited" },
]

const handlers: Handlers = {
  async ps({ all }) {
    return all ? containers : containers.filter((c) => c.status === "running")
  },
  async logs({ id, tail }) {
    if (id !== "web") throw new RpcFailure(1, `no such container: ${id}`)
    return ["one", "two", "three"].slice(-tail)
  },
  async stop({ id }) {
    if (id === "boom") throw new Error("secret: /home/me/.tsbox/key")
    return { stopped: id === "web" }
  },
}

async function connected() {
  const [clientEnd, serverEnd] = duplexPair()
  const served = serve(handlers, serverEnd)
  return { client: createClient(clientEnd), clientEnd, serverEnd, served }
}

test("requests are one JSON line with jsonrpc 2.0", () => {
  expect(encodeRequest(7, "stop", { id: "web", graceMs: 500 })).toBe(
    '{"jsonrpc":"2.0","id":7,"method":"stop","params":{"id":"web","graceMs":500}}\n',
  )
})

test("decodeResponse reads a result and an error", () => {
  expect(decodeResponse('{"jsonrpc":"2.0","id":3,"result":{"stopped":true}}')).toEqual({
    ok: true,
    value: { _tag: "Ok", id: 3, result: { stopped: true } },
  })
  expect(decodeResponse('{"jsonrpc":"2.0","id":3,"error":{"code":-32601,"message":"Method not found: x"}}')).toEqual({
    ok: true,
    value: { _tag: "Err", id: 3, error: { code: -32601, message: "Method not found: x" } },
  })
  expect(decodeResponse('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}')).toEqual({
    ok: true,
    value: { _tag: "Err", id: null, error: { code: -32700, message: "Parse error" } },
  })
})

test("decodeResponse names what is wrong with a bad response", () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ["{nope", "invalid json"],
    ["[]", "response: expected object"],
    ['{"jsonrpc":"1.0","id":1,"result":1}', 'response.jsonrpc: expected "2.0"'],
    ['{"jsonrpc":"2.0","id":"1","result":1}', "response.id: expected integer or null"],
    ['{"jsonrpc":"2.0","id":1}', "response: expected exactly one of result and error"],
    ['{"jsonrpc":"2.0","id":1,"result":1,"error":{"code":1,"message":"x"}}', "response: expected exactly one of result and error"],
    ['{"jsonrpc":"2.0","id":null,"result":1}', "response.id: expected integer"],
    ['{"jsonrpc":"2.0","id":1,"error":{"code":"1","message":"x"}}', "response.error: expected { code: integer, message: string }"],
    ['{"jsonrpc":"2.0","id":1,"error":"boom"}', "response.error: expected { code: integer, message: string }"],
  ]
  for (const [line, error] of cases) expect(decodeResponse(line)).toEqual({ ok: false, error })
})

test("lines joins chunks split anywhere and drops a trailing partial line", async () => {
  const [a, b] = duplexPair()
  for (const chunk of ['{"a":1}\n{"b"', ":2}\r\n", "\n", "partial"]) a.write(chunk)
  a.close()
  const seen: string[] = []
  for await (const line of lines(b.incoming)) seen.push(line)
  expect(seen).toEqual(['{"a":1}', '{"b":2}', ""])
})

test("dispatch answers each kind of bad request with its JSON-RPC code", async () => {
  const send = async (line: string) => JSON.parse(await dispatch(handlers, line))
  const error = (id: number | null, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } })

  expect(await send("{nope")).toEqual(error(null, ErrorCode.parse, "Parse error"))
  expect(await send("[]")).toEqual(error(null, ErrorCode.invalidRequest, "Invalid Request"))
  expect(await send('{"jsonrpc":"2.0","id":1}')).toEqual(error(1, ErrorCode.invalidRequest, "Invalid Request"))
  expect(await send('{"jsonrpc":"1.0","id":1,"method":"ps"}')).toEqual(error(1, ErrorCode.invalidRequest, "Invalid Request"))
  expect(await send('{"jsonrpc":"2.0","id":"x","method":"ps"}')).toEqual(error(null, ErrorCode.invalidRequest, "Invalid Request"))
  expect(await send('{"jsonrpc":"2.0","id":2,"method":"restart","params":{}}')).toEqual(
    error(2, ErrorCode.methodNotFound, "Method not found: restart"),
  )
  expect(await send('{"jsonrpc":"2.0","id":3,"method":"toString","params":{}}')).toEqual(
    error(3, ErrorCode.methodNotFound, "Method not found: toString"),
  )
  expect(await send('{"jsonrpc":"2.0","id":4,"method":"stop","params":{"id":"web","graceMs":"soon"}}')).toEqual(
    error(4, ErrorCode.invalidParams, "Invalid params: params.graceMs: expected integer"),
  )
  expect(await send('{"jsonrpc":"2.0","id":5,"method":"ps"}')).toEqual(
    error(5, ErrorCode.invalidParams, "Invalid params: params: expected object"),
  )
})

test("dispatch returns a result line, relays RpcFailure and hides other errors", async () => {
  const send = async (line: string) => JSON.parse(await dispatch(handlers, line))
  expect(await send('{"jsonrpc":"2.0","id":1,"method":"ps","params":{"all":false}}')).toEqual({
    jsonrpc: "2.0",
    id: 1,
    result: [{ id: "web", status: "running" }],
  })
  expect(await send('{"jsonrpc":"2.0","id":2,"method":"logs","params":{"id":"nope","tail":1}}')).toEqual({
    jsonrpc: "2.0",
    id: 2,
    error: { code: 1, message: "no such container: nope" },
  })
  const hidden = await dispatch(handlers, '{"jsonrpc":"2.0","id":3,"method":"stop","params":{"id":"boom","graceMs":0}}')
  expect(JSON.parse(hidden)).toEqual({ jsonrpc: "2.0", id: 3, error: { code: -32603, message: "Internal error" } })
  expect(hidden.includes("secret")).toBe(false)
  expect(hidden.endsWith("\n")).toBe(true)
})

test("client and server talk through an in-memory pipe, and each call infers its result", async () => {
  const { client } = await connected()

  const running = await client.call("ps", { all: false })
  const everything = await client.call("ps", { all: true })
  const tail = await client.call("logs", { id: "web", tail: 2 })
  const stopped = await client.call("stop", { id: "web", graceMs: 100 })

  expect(running).toEqual({ ok: true, value: [{ id: "web", status: "running" }] })
  expect(everything).toEqual({ ok: true, value: containers })
  expect(tail).toEqual({ ok: true, value: ["two", "three"] })
  expect(stopped).toEqual({ ok: true, value: { stopped: true } })

  if (stopped.ok) {
    const value: { readonly stopped: boolean } = stopped.value
    expect(value.stopped).toBe(true)
  }
  if (tail.ok) {
    type Lines = Expect<Equal<typeof tail.value, readonly string[]>>
    const first: string | undefined = tail.value[0]
    expect(first).toBe("two")
    const check: Lines = true
    expect(check).toBe(true)
  }

  // @ts-expect-error: "restart" is not in the method table
  void client.call("restart", { id: "web" })
  // @ts-expect-error: graceMs is a number
  void client.call("stop", { id: "web", graceMs: "100" })
  // @ts-expect-error: logs needs tail
  void client.call("logs", { id: "web" })
})

test("the method table decides the types", () => {
  type StopResult = Methods["stop"]["result"]
  type Check = Expect<Equal<StopResult, { readonly stopped: boolean }>>
  const ok: Check = true
  expect(ok).toBe(true)
})

test("a remote failure comes back as a Remote error value", async () => {
  const { client } = await connected()
  const reply = await client.call("logs", { id: "ghost", tail: 1 })
  expect(reply).toEqual({ ok: false, error: { _tag: "Remote", code: 1, message: "no such container: ghost" } })
  const hidden = await client.call("stop", { id: "boom", graceMs: 0 })
  expect(hidden).toEqual({ ok: false, error: { _tag: "Remote", code: -32603, message: "Internal error" } })
})

test("responses are matched to calls by id, even when they arrive out of order", async () => {
  const [clientEnd, serverEnd] = duplexPair()
  const client = createClient(clientEnd)
  const received: { id: number; method: string }[] = []
  void (async () => {
    for await (const line of lines(serverEnd.incoming)) {
      const request = JSON.parse(line) as { id: number; method: string }
      received.push(request)
      if (received.length === 2) {
        const [first, second] = received
        if (first === undefined || second === undefined) return
        serverEnd.write(`{"jsonrpc":"2.0","id":${second.id},"result":["from-${second.method}"]}\n`)
        serverEnd.write(`{"jsonrpc":"2.0","id":${first.id},"result":[]}\n`)
      }
    }
  })()
  const [one, two] = await Promise.all([client.call("ps", { all: true }), client.call("logs", { id: "web", tail: 1 })])
  expect(one).toEqual({ ok: true, value: [] })
  expect(two).toEqual({ ok: true, value: ["from-logs"] })
  expect(received.map((r) => r.id)).toEqual([1, 2])
})

test("a result of the wrong shape is a Protocol error, not a wrong-typed value", async () => {
  const [clientEnd, serverEnd] = duplexPair()
  const client = createClient(clientEnd)
  void (async () => {
    for await (const _line of lines(serverEnd.incoming)) {
      serverEnd.write('{"jsonrpc":"2.0","id":1,"result":[{"id":"web","status":"sleeping"}]}\n')
    }
  })()
  const reply = await client.call("ps", { all: true })
  expect(reply).toEqual({
    ok: false,
    error: { _tag: "Protocol", message: "bad ps result: result[0].status: expected created, running or exited" },
  })
})

test("when the connection ends, waiting calls and later calls get Closed", async () => {
  const [clientEnd, serverEnd] = duplexPair()
  const client = createClient(clientEnd)
  const waiting = client.call("ps", { all: true })
  serverEnd.close()
  const closed: { ok: false; error: RpcError } = { ok: false, error: { _tag: "Closed" } }
  expect(await waiting).toEqual(closed)
  expect(await client.call("ps", { all: true })).toEqual(closed)
})

test("serve answers a request split across chunks and ends when the client hangs up", async () => {
  const [clientEnd, serverEnd] = duplexPair()
  const served = serve(handlers, serverEnd)
  const replies: string[] = []
  const reading = (async () => {
    for await (const line of lines(clientEnd.incoming)) replies.push(line)
  })()
  const request = encodeRequest(9, "stop", { id: "web", graceMs: 1 })
  clientEnd.write(request.slice(0, 20))
  clientEnd.write(request.slice(20))
  clientEnd.write("\n")
  clientEnd.close()
  await served
  serverEnd.close()
  await reading
  expect(replies).toEqual(['{"jsonrpc":"2.0","id":9,"result":{"stopped":true}}'])
})
