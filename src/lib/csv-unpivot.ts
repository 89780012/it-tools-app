import { exportTable, parseTable, type DataTable } from './table-data'

const sourceLimit = 1_000_000
const outputLimit = 2_000_000
const rowLimit = 50_000
const previewRows = 20
const previewLimit = 12_000

export type CsvUnpivotDelimiter = ',' | ';'
export type CsvUnpivotErrorCode = 'empty' | 'sourceLimit' | 'invalid' | 'columns' | 'tableLimit' | 'noRows' | 'selection' | 'names' | 'rowLimit' | 'outputLimit'

export class CsvUnpivotError extends Error {
  constructor(readonly code: CsvUnpivotErrorCode) {
    super(code)
  }
}

export function readWideCsv(source: string, delimiter: CsvUnpivotDelimiter): DataTable {
  if (source.length > sourceLimit) throw new CsvUnpivotError('sourceLimit')
  if (!source.trim()) throw new CsvUnpivotError('empty')

  let table: DataTable
  try {
    table = parseTable(source, delimiter)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    switch (error.message) {
      case 'invalid': throw new CsvUnpivotError('invalid')
      case 'columns': throw new CsvUnpivotError('columns')
      case 'tooLarge': throw new CsvUnpivotError('tableLimit')
      default: throw error
    }
  }
  if (!table.rows.length) throw new CsvUnpivotError('noRows')
  return table
}

export function unpivotCsv(
  table: DataTable,
  selected: ReadonlySet<number>,
  names: [string, string],
  delimiter: CsvUnpivotDelimiter,
) {
  const expanded: number[] = []
  const retained: number[] = []
  table.columns.forEach((_, index) => (selected.has(index) ? expanded : retained).push(index))
  if (!expanded.length || expanded.length !== selected.size) throw new CsvUnpivotError('selection')

  const retainedNames = retained.map(index => table.columns[index])
  const newNames = names.map(name => name.trim())
  if (newNames.some(name => !name || /[\r\n]/.test(name)) ||
      newNames[0] === newNames[1] || newNames.some(name => retainedNames.includes(name))) {
    throw new CsvUnpivotError('names')
  }
  const columns = [...retainedNames, ...newNames]
  const rowCount = table.rows.length * expanded.length
  if (rowCount > rowLimit) throw new CsvUnpivotError('rowLimit')

  const rows: string[][] = []
  let units = columns.reduce((total, name) => total + name.length, columns.length - 1)
  for (const sourceRow of table.rows) {
    const identifiers = retained.map(index => sourceRow[index])
    const identifierUnits = identifiers.reduce((total, value) => total + value.length, 0)
    for (const index of expanded) {
      const attribute = table.columns[index]
      const value = sourceRow[index]
      units += identifierUnits + attribute.length + value.length + columns.length + 1
      if (units > outputLimit) throw new CsvUnpivotError('outputLimit')
      rows.push([...identifiers, attribute, value])
    }
  }

  const text = exportTable({ columns, rows }, delimiter)
  if (text.length > outputLimit) throw new CsvUnpivotError('outputLimit')
  const preview = (rows.length > previewRows ? exportTable({ columns, rows: rows.slice(0, previewRows) }, delimiter) : text)
    .slice(0, previewLimit).replace(/[\uD800-\uDBFF]$/, '')
  return { text, preview, rowCount }
}
