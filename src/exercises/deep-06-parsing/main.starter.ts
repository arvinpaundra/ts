// Relay lets a subscriber filter incoming webhooks with a tiny DSL:
//   source == github && event in (push, pull)
// The string is a type-level program. Tokenize (given below) turns it into tokens. You write the
// parser that turns tokens into a typed AST, derive the event type a filter needs from the AST,
// and write the runtime parser that agrees with it.
//
// Grammar: filter := cond ('&&' cond)*   cond := field '==' value | field 'in' '(' value (',' value)* ')'
// Fields and values are identifiers: letters, digits, underscore.
//
// Rules:
// - ParseCond<T> reads one condition from the front of a token tuple and returns
//   [Condition, RestOfTokens], or a ParseError. ParseList does the same for the value list.
// - ParseFilter<S> is a tuple of conditions with exact literals, for example
//   [{ readonly op: "eq"; readonly field: "source"; readonly value: "github" }]. An in-list is a
//   tuple: values: ["push", "pull"]. Anything malformed is a ParseError<...> (a type that
//   extends ParseErrorBrand), never a Condition tuple.
// - Fields<A> is the union of the field names of an AST. FilterInput<A> is an object with one
//   string property per field.
// - CompiledFilter<S> is (event: FilterInput<ParseFilter<S>>) => boolean when S parses, and the
//   ParseError itself when it does not, so calling the result is a compile error.
// - parseFilter(source) is the runtime twin: it returns the same conditions as plain objects and
//   throws an Error whose message contains "invalid filter" for malformed input.
// - compileFilter(source) returns a function that is true when every condition matches the
//   event. A missing field never matches. It throws like parseFilter.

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

// TODO: read one condition from the front of the tokens. Return [Condition, Rest] or a ParseError.
type ParseCond<T extends Token[]> = never

// TODO: read the values of an in-list until ')'. Return [Condition, Rest] or a ParseError.
type ParseList<T extends Token[], F extends string, Acc extends string[] = []> = never

// TODO: read conditions separated by '&&' until the tokens run out. Carry the conditions in a tuple accumulator.
type ParseAll<T extends Token[], Acc extends Condition[] = []> = never

export type ParseFilter<S extends string> = Condition[]

export type Fields<A extends readonly Condition[]> = string

export type FilterInput<A extends readonly Condition[]> = Record<string, string>

export type CompiledFilter<S extends string> = (event: Record<string, string>) => boolean

export function parseFilter(source: string): Condition[] {
  return []
}

export function compileFilter<S extends string>(source: S): CompiledFilter<S> {
  return () => true
}
