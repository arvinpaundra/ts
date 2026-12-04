import { expect, test } from "bun:test"
import { createDb, type Checked, type Params, type Row, type Schema, type Tables } from "./main.ts"

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

type Status = "queued" | "running" | "done" | "failed"

export type SelectedColumns = Expect<
  Equal<Row<"SELECT id, status FROM jobs WHERE source = ?">, { id: string; status: Status }>
>
export type SelectedWithAlias = Expect<
  Equal<Row<"SELECT id AS job, attempts AS tries FROM jobs">, { job: string; tries: number }>
>
export type SelectedWithoutSpaces = Expect<Equal<Row<"SELECT id,source FROM jobs">, { id: string; source: string }>>
export type SelectedStar = Expect<Equal<Row<"SELECT * FROM sources">, Schema["sources"]>>
export type SelectedFromOtherTable = Expect<
  Equal<Row<"SELECT event, received_at FROM webhooks">, { event: string; received_at: number }>
>
export type NoParams = Expect<Equal<Params<"SELECT id FROM jobs">, []>>
export type OneParam = Expect<Equal<Params<"SELECT id FROM jobs WHERE source = ?">, [string]>>
export type TwoParams = Expect<Equal<Params<"SELECT id FROM jobs WHERE status = ? AND attempts = ?">, [Status, number]>>
export type ValidQueryIsUnchanged = Expect<Equal<Checked<"SELECT id FROM jobs">, "SELECT id FROM jobs">>
export type UnknownColumn = Expect<
  Equal<Checked<"SELECT sttus FROM jobs">, "error: unknown column 'sttus' in table 'jobs'">
>
export type UnknownWhereColumn = Expect<
  Equal<Checked<"SELECT id FROM jobs WHERE nope = ?">, "error: unknown column 'nope' in table 'jobs'">
>
export type UnknownTable = Expect<Equal<Checked<"SELECT id FROM job">, "error: unknown table 'job'">>
export type ColumnFromAnotherTable = Expect<
  Equal<Checked<"SELECT secret FROM jobs">, "error: unknown column 'secret' in table 'jobs'">
>

const tables: Tables = {
  jobs: [
    { id: "j1", status: "queued", source: "github", attempts: 0 },
    { id: "j2", status: "done", source: "github", attempts: 1 },
    { id: "j3", status: "failed", source: "stripe", attempts: 3 }
  ],
  webhooks: [{ id: "w1", source: "github", event: "push", received_at: 100 }],
  sources: [
    { name: "github", secret: "s1", enabled: true },
    { name: "stripe", secret: "s2", enabled: false }
  ]
}

const db = createDb(tables)

export function typeChecks() {
  const result = db.query("SELECT id, status FROM jobs WHERE source = ?", "github")
  type Rows = Expect<Equal<typeof result.rows, Array<{ id: string; status: Status }>>>
  const rows: Rows = true

  const aliased = db.query("SELECT name AS source FROM sources")
  type Aliased = Expect<Equal<(typeof aliased.rows)[number], { source: string }>>
  const aliasedCheck: Aliased = true

  // @ts-expect-error: no column called sttus in jobs
  db.query("SELECT sttus FROM jobs")
  // @ts-expect-error: no table called job
  db.query("SELECT id FROM job")
  // @ts-expect-error: the WHERE column does not exist
  db.query("SELECT id FROM jobs WHERE nope = ?", "x")
  // @ts-expect-error: one placeholder needs one argument
  db.query("SELECT id FROM jobs WHERE source = ?")
  // @ts-expect-error: no placeholder, so no arguments
  db.query("SELECT id FROM jobs", "github")
  // @ts-expect-error: attempts is a number
  db.query("SELECT id FROM jobs WHERE attempts = ?", "3")
  // @ts-expect-error: status only accepts the status literals
  db.query("SELECT id FROM jobs WHERE status = ?", "paused")
  // @ts-expect-error: keywords are upper case in this grammar
  db.query("select id from jobs")
  // @ts-expect-error: only `<column> = ?` conditions are supported
  db.query("SELECT id FROM jobs WHERE attempts > ?", 1)
  // @ts-expect-error: the row has no `attempts` property
  return [rows, aliasedCheck, result.rows[0]?.attempts]
}

test("projects the selected columns and nothing else", () => {
  expect(db.query("SELECT id, status FROM jobs").rows).toEqual([
    { id: "j1", status: "queued" },
    { id: "j2", status: "done" },
    { id: "j3", status: "failed" }
  ])
})

test("AS renames a column and SELECT * returns every column", () => {
  expect(db.query("SELECT name AS source, enabled AS on FROM sources").rows).toEqual([
    { source: "github", on: true },
    { source: "stripe", on: false }
  ])
  expect(db.query("SELECT * FROM webhooks").rows).toEqual([{ id: "w1", source: "github", event: "push", received_at: 100 }])
})

test("WHERE compares each column to its parameter, in order", () => {
  expect(db.query("SELECT id FROM jobs WHERE source = ?", "github").rows).toEqual([{ id: "j1" }, { id: "j2" }])
  expect(db.query("SELECT id FROM jobs WHERE source = ? AND attempts = ?", "github", 1).rows).toEqual([{ id: "j2" }])
  expect(db.query("SELECT id FROM jobs WHERE status = ?", "failed").rows).toEqual([{ id: "j3" }])
  expect(db.query("SELECT id FROM jobs WHERE attempts = ?", 99).rows).toEqual([])
})

test("the interpreter rejects what the types reject, with the same messages", () => {
  expect(() =>
    // @ts-expect-error: no table called job
    db.query("SELECT id FROM job")
  ).toThrow("unknown table 'job'")
  expect(() =>
    // @ts-expect-error: no column called sttus in jobs
    db.query("SELECT sttus FROM jobs")
  ).toThrow("unknown column 'sttus' in table 'jobs'")
  expect(() =>
    // @ts-expect-error: the WHERE column does not exist
    db.query("SELECT id FROM jobs WHERE nope = ?", "x")
  ).toThrow("unknown column 'nope' in table 'jobs'")
  expect(() =>
    // @ts-expect-error: keywords are upper case in this grammar
    db.query("select id from jobs")
  ).toThrow("expected SELECT")
})

test("the interpreter checks the parameter count", () => {
  expect(() =>
    // @ts-expect-error: one placeholder needs one argument
    db.query("SELECT id FROM jobs WHERE source = ?")
  ).toThrow("expected 1 parameters but got 0")
  expect(() =>
    // @ts-expect-error: no placeholder, so no arguments
    db.query("SELECT id FROM jobs", "github")
  ).toThrow("expected 0 parameters but got 1")
})
