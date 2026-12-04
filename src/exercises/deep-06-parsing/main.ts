type Space = " " | "\n" | "\t"
type Lower =
  | "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m"
  | "n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z"
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
type IdentChar = Lower | Uppercase<Lower> | Digit | "_"

export interface ParseErrorBrand {
  readonly __brand: "ParseError"
}
export type ParseError<M extends string> = `ParseError: ${M}` & ParseErrorBrand

export type Token = "==" | "&&" | "(" | ")" | "," | { readonly id: string }

export type Condition =
  | { readonly op: "eq"; readonly field: string; readonly value: string }
  | { readonly op: "in"; readonly field: string; readonly values: readonly string[] }

type TakeIdent<S extends string, Acc extends string = ""> = S extends `${infer C}${infer Rest}`
  ? C extends IdentChar
    ? TakeIdent<Rest, `${Acc}${C}`>
    : [Acc, S]
  : [Acc, S]

export type Tokenize<S extends string, Out extends Token[] = []> = S extends `${Space}${infer R}`
  ? Tokenize<R, Out>
  : S extends `==${infer R}`
    ? Tokenize<R, [...Out, "=="]>
    : S extends `&&${infer R}`
      ? Tokenize<R, [...Out, "&&"]>
      : S extends `(${infer R}`
        ? Tokenize<R, [...Out, "("]>
        : S extends `)${infer R}`
          ? Tokenize<R, [...Out, ")"]>
          : S extends `,${infer R}`
            ? Tokenize<R, [...Out, ","]>
            : S extends ""
              ? Out
              : TakeIdent<S> extends [infer Id extends string, infer R extends string]
                ? Id extends ""
                  ? ParseError<`unexpected character in '${S}'`>
                  : Tokenize<R, [...Out, { readonly id: Id }]>
                : never

type ParseList<T extends Token[], F extends string, Acc extends string[] = []> = T extends [
  { readonly id: infer V extends string },
  ")",
  ...infer Rest extends Token[],
]
  ? [{ readonly op: "in"; readonly field: F; readonly values: [...Acc, V] }, Rest]
  : T extends [{ readonly id: infer V extends string }, ",", ...infer Rest extends Token[]]
    ? ParseList<Rest, F, [...Acc, V]>
    : ParseError<"expected a value followed by ',' or ')' in the list">

type ParseCond<T extends Token[]> = T extends [
  { readonly id: infer F extends string },
  "==",
  { readonly id: infer V extends string },
  ...infer Rest extends Token[],
]
  ? [{ readonly op: "eq"; readonly field: F; readonly value: V }, Rest]
  : T extends [{ readonly id: infer F extends string }, { readonly id: "in" }, "(", ...infer Rest extends Token[]]
    ? ParseList<Rest, F>
    : ParseError<"expected 'field == value' or 'field in (a, b)'">

type ParseAll<T extends Token[], Acc extends Condition[] = []> = ParseCond<T> extends [
  infer C extends Condition,
  infer Rest extends Token[],
]
  ? Rest extends []
    ? [...Acc, C]
    : Rest extends ["&&", ...infer Next extends Token[]]
      ? ParseAll<Next, [...Acc, C]>
      : ParseError<"expected '&&' or the end of the filter">
  : ParseCond<T>

export type ParseFilter<S extends string> = Tokenize<S> extends infer T
  ? T extends ParseErrorBrand
    ? T
    : T extends Token[]
      ? ParseAll<T>
      : never
  : never

export type Fields<A extends readonly Condition[]> = A[number]["field"]

export type FilterInput<A extends readonly Condition[]> = { [K in Fields<A>]: string }

export type CompiledFilter<S extends string> = ParseFilter<S> extends infer A
  ? A extends Condition[]
    ? (event: FilterInput<A>) => boolean
    : A
  : never

function tokenize(source: string): string[] {
  return source.match(/==|&&|[(),]|\w+|\S/g) ?? []
}

function isWord(token: string | undefined): token is string {
  return token !== undefined && /^\w+$/.test(token)
}

export function parseFilter(source: string): Condition[] {
  const tokens = tokenize(source)
  let pos = 0
  const fail = (): never => {
    throw new Error(`invalid filter: ${source}`)
  }
  const word = (): string => {
    const token = tokens[pos]
    if (!isWord(token)) return fail()
    pos += 1
    return token
  }
  const expect = (want: string): void => {
    if (tokens[pos] !== want) fail()
    pos += 1
  }
  const conditions: Condition[] = []
  for (;;) {
    const field = word()
    if (tokens[pos] === "==") {
      pos += 1
      conditions.push({ op: "eq", field, value: word() })
    } else {
      if (word() !== "in") fail()
      expect("(")
      const values = [word()]
      while (tokens[pos] === ",") {
        pos += 1
        values.push(word())
      }
      expect(")")
      conditions.push({ op: "in", field, values })
    }
    if (pos >= tokens.length) return conditions
    expect("&&")
  }
}

export function compileFilter<S extends string>(source: S): CompiledFilter<S>
export function compileFilter(source: string): unknown {
  const conditions = parseFilter(source)
  return (event: Record<string, string>) =>
    conditions.every((c) => {
      const actual = event[c.field]
      if (actual === undefined) return false
      return c.op === "eq" ? actual === c.value : c.values.includes(actual)
    })
}
