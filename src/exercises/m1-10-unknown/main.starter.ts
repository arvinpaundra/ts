// relay.json is read from disk as text. JSON.parse returns `any`, and `any` switches the checker off
// for everything it touches, so this type-checks and accepts anything. The hidden tests require
// validate to take `unknown`. Then make it check every rule.
//
// Rules:
// - The file must hold an object (not null, not an array): relay.json must be an object
// - Unknown keys are rejected, which catches typos: unknown key: <key>
// - port, if present, must be a number: port must be a number
// - queueUrl, if present, must be a string: queueUrl must be a string
// - tags, if present, must be an array of strings: tags must be an array of strings. Missing means [].
// - Text that is not JSON throws an error starting with: relay.json is not valid JSON

export interface FileConfig {
  readonly port?: number
  readonly queueUrl?: string
  readonly tags: readonly string[]
}

export function validate(input: any): FileConfig {
  return input
}

export function parseConfigFile(text: string): FileConfig {
  return validate(JSON.parse(text))
}
