import { parseTable, type DataTable } from './table-data'

export const csvDiffTextLimit = 100_000
export const csvDiffRowLimit = 5_000
export const csvDiffExample = {
  before: 'sku,warehouse,stock\n001,East,12\n001,West,4\n002,East,3\n003,West,9',
  after: 'warehouse,sku,stock\nWest,001,4\nEast,001,16\nWest,003,9\nEast,004,5',
}

export type CsvDiffDelimiter = ',' | ';' | '\t'
export type SnapshotSide = 'before' | 'after'
type SnapshotError = 'empty' | 'textLimit' | 'syntax' | 'shape' | 'tableLimit' | 'headers'
type KeyError =
  | { error: 'selection' }
  | { error: 'emptyKey'; side: SnapshotSide; row: number }
  | { error: 'duplicateKey'; side: SnapshotSide; row: number; first: number }

function readSnapshot(source: string, delimiter: CsvDiffDelimiter): DataTable | SnapshotError {
  if (source.length > csvDiffTextLimit) return 'textLimit'
  if (!source.trim()) return 'empty'
  try {
    const table = parseTable(source, delimiter)
    return table.rows.length > csvDiffRowLimit ? 'tableLimit' : table
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case 'invalid': return 'syntax'
        case 'columns': return 'shape'
        case 'tooLarge': return 'tableLimit'
      }
    }
    throw error
  }
}

export function readCsvSnapshots(source: Record<SnapshotSide, string>, delimiter: CsvDiffDelimiter) {
  const before = readSnapshot(source.before, delimiter)
  if (typeof before === 'string') return { ok: false as const, error: before, side: 'before' as const }
  const after = readSnapshot(source.after, delimiter)
  if (typeof after === 'string') return { ok: false as const, error: after, side: 'after' as const }

  const afterIndices = before.columns.map(column => after.columns.indexOf(column))
  if (before.columns.length !== after.columns.length || afterIndices.includes(-1)) {
    return { ok: false as const, error: 'headers' as const, side: 'after' as const }
  }
  return {
    ok: true as const,
    snapshots: {
      columns: before.columns,
      before: before.rows,
      after: after.rows.map(row => afterIndices.map(index => row[index])),
    },
  }
}

export type CsvSnapshots = Extract<ReturnType<typeof readCsvSnapshots>, { ok: true }>['snapshots']

type RecordValues = { key: string[]; values: string[] }
type CellChange = { columnIndex: number; before: string; after: string }

export type CsvDiffReport = {
  columns: string[]
  keyColumns: string[]
  added: RecordValues[]
  removed: RecordValues[]
  changed: { key: string[]; cells: CellChange[] }[]
  unchanged: number
}

function indexRows(rows: string[][], keys: number[], side: SnapshotSide) {
  const records = new Map<string, RecordValues & { row: number }>()
  for (const [index, values] of rows.entries()) {
    const row = index + 1
    const key = keys.map(column => values[column])
    if (key.includes('')) return { error: 'emptyKey', side, row } satisfies KeyError
    // Encode the tuple without relying on any separator being absent from cell values.
    const id = JSON.stringify(key)
    const first = records.get(id)
    if (first) return { error: 'duplicateKey', side, row, first: first.row } satisfies KeyError
    records.set(id, { key, values, row })
  }
  return records
}

export function compareCsvSnapshots(snapshots: CsvSnapshots, selected: ReadonlySet<number>) {
  const { columns, before, after } = snapshots
  const keys = columns.flatMap((_, index) => selected.has(index) ? [index] : [])
  if (!keys.length || keys.length !== selected.size) return { error: 'selection' } satisfies KeyError
  const previous = indexRows(before, keys, 'before')
  if (!(previous instanceof Map)) return previous
  const current = indexRows(after, keys, 'after')
  if (!(current instanceof Map)) return current

  const report: CsvDiffReport = {
    columns, keyColumns: keys.map(index => columns[index]), added: [], removed: [], changed: [], unchanged: 0,
  }
  for (const [id, { key, values }] of current) {
    const old = previous.get(id)
    if (!old) {
      report.added.push({ key, values })
      continue
    }
    const cells: CellChange[] = []
    values.forEach((value, columnIndex) => {
      if (old.values[columnIndex] !== value) cells.push({ columnIndex, before: old.values[columnIndex], after: value })
    })
    if (cells.length) report.changed.push({ key, cells })
    else report.unchanged++
  }
  for (const [id, { key, values }] of previous) {
    if (!current.has(id)) report.removed.push({ key, values })
  }
  return { report }
}
