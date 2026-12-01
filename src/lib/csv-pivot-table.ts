import Papa from 'papaparse'
import { parseTable, type DataTable } from './table-data'

const inputLimit = 200_000
const axisLimit = 50
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const spreadsheetFormula = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/u

type ErrorCode = 'empty' | 'length' | 'invalid' | 'columns' | 'size' | 'noRows' | 'fields' | 'groups' | 'number' | 'overflow'
export type PivotMethod = 'count' | 'sum'
export type PivotDelimiter = ',' | ';' | '\t'

export class CsvPivotError extends Error {
  constructor(readonly code: ErrorCode, readonly record = 0) {
    super(code)
  }
}

export function readPivotCsv(source: string, delimiter: PivotDelimiter): DataTable {
  if (source.length > inputLimit) throw new CsvPivotError('length')
  if (!source.trim()) throw new CsvPivotError('empty')
  let table: DataTable
  try {
    table = parseTable(source, delimiter)
  } catch (caught) {
    if (!(caught instanceof Error)) throw caught
    if (caught.message === 'columns') throw new CsvPivotError('columns')
    if (caught.message === 'tooLarge') throw new CsvPivotError('size')
    if (caught.message === 'invalid') throw new CsvPivotError('invalid')
    throw caught
  }
  if (table.columns.length < 2) throw new CsvPivotError('columns')
  if (!table.rows.length) throw new CsvPivotError('noRows')
  return table
}

export interface PivotTable {
  rows: string[]
  columns: string[]
  cells: (number | null)[][]
  rowTotals: number[]
  columnTotals: number[]
  total: number
}

function groupIndex(groups: Map<string, number>, label: string) {
  const existing = groups.get(label)
  if (existing !== undefined) return existing
  const index = groups.size
  if (index >= axisLimit) throw new CsvPivotError('groups')
  groups.set(label, index)
  return index
}

function add(left: number, right: number, record: number) {
  const total = left + right
  if (!Number.isFinite(total)) throw new CsvPivotError('overflow', record)
  return total
}

export function buildCsvPivot(
  table: DataTable,
  rowField: number,
  columnField: number,
  method: PivotMethod,
  valueField: number,
): PivotTable {
  if (rowField === columnField || table.columns[rowField] === undefined || table.columns[columnField] === undefined ||
      (method === 'sum' && table.columns[valueField] === undefined)) throw new CsvPivotError('fields')
  const rows = new Map<string, number>()
  const columns = new Map<string, number>()
  const cells: number[][] = []
  const rowTotals: number[] = []
  const columnTotals: number[] = []
  let total = 0

  for (const [index, record] of table.rows.entries()) {
    const row = groupIndex(rows, record[rowField])
    const column = groupIndex(columns, record[columnField])
    const recordNumber = index + 2
    let value = 1
    if (method === 'sum') {
      const raw = record[valueField].trim()
      value = Number(raw)
      if (!decimal.test(raw) || !Number.isFinite(value)) throw new CsvPivotError('number', recordNumber)
    }
    const rowCells = cells[row] ?? (cells[row] = [])
    rowCells[column] = add(rowCells[column] ?? 0, value, recordNumber)
    rowTotals[row] = add(rowTotals[row] ?? 0, value, recordNumber)
    columnTotals[column] = add(columnTotals[column] ?? 0, value, recordNumber)
    total = add(total, value, recordNumber)
  }

  const labels = [...columns.keys()]
  return {
    rows: [...rows.keys()], columns: labels,
    cells: cells.map(row => labels.map((_, index) => row[index] ?? null)),
    rowTotals, columnTotals, total,
  }
}

export function exportCsvPivot(pivot: PivotTable, rowLabel: string, totalLabel: string) {
  return Papa.unparse([
    [rowLabel, ...pivot.columns, totalLabel],
    ...pivot.rows.map((label, index) => [label, ...pivot.cells[index], pivot.rowTotals[index]]),
    [totalLabel, ...pivot.columnTotals, pivot.total],
  ], { delimiter: ',', newline: '\r\n', escapeFormulae: spreadsheetFormula })
}
