export interface FileConfig {
  readonly port?: number
  readonly queueUrl?: string
  readonly tags: readonly string[]
}

const KEYS: readonly string[] = ["port", "queueUrl", "tags"]

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string")

export function validate(input: unknown): FileConfig {
  if (!isRecord(input)) throw new Error("relay.json must be an object")
  for (const key of Object.keys(input)) {
    if (!KEYS.includes(key)) throw new Error(`unknown key: ${key}`)
  }
  const { port, queueUrl, tags } = input
  if (port !== undefined && typeof port !== "number") throw new Error("port must be a number")
  if (queueUrl !== undefined && typeof queueUrl !== "string") throw new Error("queueUrl must be a string")
  if (tags !== undefined && !isStringArray(tags)) throw new Error("tags must be an array of strings")
  return {
    ...(port === undefined ? {} : { port }),
    ...(queueUrl === undefined ? {} : { queueUrl }),
    tags: tags ?? []
  }
}

export function parseConfigFile(text: string): FileConfig {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    throw new Error(`relay.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  return validate(data)
}
