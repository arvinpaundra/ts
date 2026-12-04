// Relay's dashboard runs SQL over in-memory tables, and a typo in a query string should be a type error,
// not a runtime surprise. `db.query("SELECT id, status FROM jobs WHERE source = ?", "github")` must type its
// rows and its parameters from the SQL text itself.
// The schema, Trim, Split, the runtime `plan` parser and the table checks are given and correct. In the starter
// every query is typed loosely and the interpreter ignores columns, aliases and WHERE.
// Write the type-level parser (the types after `Split`) and fill in the interpreter in `createDb`.
//
// Grammar (small on purpose, keywords upper case, single spaces):
//   SELECT <columns> FROM <table> [WHERE <column> = ? [AND <column> = ?]...]
//   <columns> is `*`, or comma-separated `<column>` or `<column> AS <alias>`.
//
// Rules:
// - Row<Q> is the exact row type: only the selected columns, under their alias, with the table's column types.
//   `*` gives the whole table row.
// - Params<Q> is a tuple with one entry per `?`, typed as the column it is compared with: [string, number].
// - Checked<Q> is Q for a valid query. Otherwise it is the string type "error: <message>", so the argument is
//   rejected and the editor shows the message. The messages are exactly:
//     "error: unknown table 'job'"
//     "error: unknown column 'sttus' in table 'jobs'"      (also for columns in WHERE)
//     "error: expected SELECT <columns> FROM <table> [WHERE <column> = ? [AND ...]]"
//   A condition that is not `<column> = ?` is "error: expected '<column> = ?' but found '<condition>'".
// - At runtime query returns { rows } with the selected columns under their aliases, keeps only the rows where
//   each WHERE column equals its parameter (in order), and throws RangeError "expected N parameters but got M"
//   when the argument count is wrong. `plan` already throws for unknown tables and columns.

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

export type Checked<Q extends string> = Q

export type Params<Q extends string> = unknown[]

export type Row<Q extends string> = Record<string, unknown>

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
    const { table } = plan(sql)
    const source: ReadonlyArray<Record<string, unknown>> = tables[table]
    return { rows: [...source] }
  }
  return { query }
}
