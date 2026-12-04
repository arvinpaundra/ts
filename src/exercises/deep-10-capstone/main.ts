export interface Schema {
  readonly jobs: {
    id: string
    status: "queued" | "running" | "done" | "failed"
    source: string
    attempts: number
  }
  readonly webhooks: { id: string; source: string; event: string; received_at: number }
  readonly sources: { name: string; secret: string; enabled: boolean }
}

export type Tables = { readonly [T in keyof Schema]: ReadonlyArray<Schema[T]> }

type TableName = keyof Schema

export type SqlError<M extends string> = { readonly error: M }

type Trim<S extends string> = S extends ` ${infer R}` ? Trim<R> : S extends `${infer R} ` ? Trim<R> : S

type Split<S extends string, D extends string, Acc extends string[] = []> = S extends `${infer H}${D}${infer T}`
  ? Split<T, D, [...Acc, Trim<H>]>
  : [...Acc, Trim<S>]

type ColumnPair<T extends TableName, Item extends string> = Item extends `${infer C} AS ${infer A}`
  ? Pair<T, Trim<C>, Trim<A>>
  : Pair<T, Item, Item>

type Pair<T extends TableName, C extends string, A extends string> = C extends keyof Schema[T]
  ? readonly [A, C]
  : SqlError<`unknown column '${C}' in table '${T}'`>

type ParseColumns<
  T extends TableName,
  Items extends string[],
  Acc extends ReadonlyArray<readonly [string, string]> = []
> = Items extends [infer H extends string, ...infer R extends string[]]
  ? ColumnPair<T, H> extends infer P
    ? P extends SqlError<string>
      ? P
      : P extends readonly [string, string]
        ? ParseColumns<T, R, [...Acc, P]>
        : never
    : never
  : Acc[number]

type AllColumns<T extends TableName> = {
  [K in keyof Schema[T] & string]: readonly [K, K]
}[keyof Schema[T] & string]

type ParseWhere<
  T extends TableName,
  Items extends string[],
  Acc extends unknown[] = []
> = Items extends [infer H extends string, ...infer R extends string[]]
  ? H extends `${infer C} = ?`
    ? Trim<C> extends keyof Schema[T]
      ? ParseWhere<T, R, [...Acc, Schema[T][Trim<C>]]>
      : SqlError<`unknown column '${Trim<C>}' in table '${T}'`>
    : SqlError<`expected '<column> = ?' but found '${H}'`>
  : Acc

type Parsed<T extends TableName, Columns extends readonly [string, string], Params extends unknown[]> = {
  readonly table: T
  readonly columns: Columns
  readonly params: Params
}

type WithWhere<T extends TableName, Columns extends readonly [string, string], Where extends string> =
  ParseWhere<T, Split<Where, " AND ">> extends infer P
    ? P extends SqlError<string>
      ? P
      : P extends unknown[]
        ? Parsed<T, Columns, P>
        : never
    : never

type WithTable<T extends TableName, Cols extends string, Where extends string | undefined> =
  (Cols extends "*" ? AllColumns<T> : ParseColumns<T, Split<Cols, ",">>) extends infer C
    ? [C] extends [SqlError<string>]
      ? C
      : [C] extends [readonly [string, string]]
        ? Where extends string
          ? WithWhere<T, C, Where>
          : Parsed<T, C, []>
        : never
    : never

type Parse<Q extends string> = Q extends `SELECT ${infer Cols} FROM ${infer Rest}`
  ? Rest extends `${infer Table} WHERE ${infer Where}`
    ? Trim<Table> extends infer N
      ? N extends TableName
        ? WithTable<N, Trim<Cols>, Trim<Where>>
        : SqlError<`unknown table '${Trim<Table>}'`>
      : never
    : Trim<Rest> extends infer N
      ? N extends TableName
        ? WithTable<N, Trim<Cols>, undefined>
        : SqlError<`unknown table '${Trim<Rest>}'`>
      : never
  : SqlError<"expected SELECT <columns> FROM <table> [WHERE <column> = ? [AND ...]]">

export type Checked<Q extends string> = Parse<Q> extends SqlError<infer M> ? `error: ${M}` : Q

export type Params<Q extends string> = Parse<Q> extends { readonly params: infer P extends unknown[] } ? P : []

export type Row<Q extends string> = Parse<Q> extends {
  readonly table: infer T extends TableName
  readonly columns: infer C extends readonly [string, string]
}
  ? { [P in C as P[0]]: P[1] extends keyof Schema[T] ? Schema[T][P[1]] : never }
  : never

export interface QueryResult<Q extends string> {
  readonly rows: Array<Row<Q>>
}

export interface Db {
  query<const Q extends string>(sql: Checked<Q>, ...params: Params<Q>): QueryResult<Q>
}

const COLUMNS: { readonly [T in TableName]: ReadonlyArray<keyof Schema[T] & string> } = {
  jobs: ["id", "status", "source", "attempts"],
  webhooks: ["id", "source", "event", "received_at"],
  sources: ["name", "secret", "enabled"]
}

interface Plan {
  readonly table: TableName
  readonly columns: ReadonlyArray<readonly [string, string]>
  readonly where: readonly string[]
}

function isTable(name: string): name is TableName {
  return Object.hasOwn(COLUMNS, name)
}

function conditionColumn(condition: string): string {
  const match = /^(\S+) = \?$/.exec(condition)
  if (match === null) throw new SyntaxError(`expected '<column> = ?' but found '${condition}'`)
  return match[1] ?? ""
}

function plan(sql: string): Plan {
  const match = /^SELECT (.+?) FROM (\S+)(?: WHERE (.+))?$/.exec(sql.trim())
  if (match === null) throw new SyntaxError("expected SELECT <columns> FROM <table> [WHERE <column> = ? [AND ...]]")
  const [, cols = "", table = "", where] = match
  if (!isTable(table)) throw new SyntaxError(`unknown table '${table}'`)
  const allowed: readonly string[] = COLUMNS[table]
  const columns =
    cols.trim() === "*"
      ? allowed.map((column): readonly [string, string] => [column, column])
      : cols.split(",").map((item): readonly [string, string] => {
          const [column = "", alias = column] = item.split(" AS ").map((part) => part.trim())
          return [alias, column]
        })
  const conditions = where === undefined ? [] : where.split(" AND ").map((part) => conditionColumn(part.trim()))
  for (const column of [...columns.map(([, name]) => name), ...conditions]) {
    if (!allowed.includes(column)) throw new SyntaxError(`unknown column '${column}' in table '${table}'`)
  }
  return { table, columns, where: conditions }
}

export function createDb(tables: Tables): Db {
  function query<const Q extends string>(sql: Checked<Q>, ...params: Params<Q>): QueryResult<Q>
  function query(sql: string, ...params: unknown[]): { rows: Array<Record<string, unknown>> } {
    const { table, columns, where } = plan(sql)
    if (params.length !== where.length) {
      throw new RangeError(`expected ${where.length} parameters but got ${params.length}`)
    }
    const source: ReadonlyArray<Record<string, unknown>> = tables[table]
    const matching = source.filter((row) => where.every((column, i) => row[column] === params[i]))
    return {
      rows: matching.map((row) => Object.fromEntries(columns.map(([alias, column]) => [alias, row[column]])))
    }
  }
  return { query }
}
