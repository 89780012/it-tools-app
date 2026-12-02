import Papa from 'papaparse'
import { parseTable, type DataTable } from './table-data'

export type JoinDelimiter = ',' | ';' | '\t'
export type JoinMode = 'inner' | 'left' | 'full'
type JoinErrorCode = 'empty' | 'length' | 'invalid' | 'columns' | 'size' | 'keys' | 'outputLimit'

const inputLimit = 200_000
const outputRowLimit = 10_000
const outputUnitLimit = 500_000
const spreadsheetFormula = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/u

export class CsvJoinError extends Error {
  constructor(readonly code: JoinErrorCode) {
    super(code)
  }
}

export function readJoinTable(source: string, delimiter: JoinDelimiter): DataTable {
  if (source.length > inputLimit) throw new CsvJoinError('length')
  if (!source.trim()) throw new CsvJoinError('empty')
  try {
    return parseTable(source, delimiter)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    if (error.message === 'columns') throw new CsvJoinError('columns')
    if (error.message === 'tooLarge') throw new CsvJoinError('size')
    if (error.message === 'invalid') throw new CsvJoinError('invalid')
    throw error
  }
}

function rowUnits(row: string[]) {
  return row.reduce((total, cell) => total + cell.length + 1, 0)
}

export function joinCsvTables(
  left: DataTable,
  right: DataTable,
  leftKey: number,
  rightKey: number,
  mode: JoinMode,
): DataTable {
  if (left.columns[leftKey] === undefined || right.columns[rightKey] === undefined) throw new CsvJoinError('keys')
  const columns = [...left.columns.map(name => `left.${name}`), ...right.columns.map(name => `right.${name}`)]
  const rightIndex = new Map<string, number[]>()
  const rightSizes = right.rows.map(rowUnits)
  for (const [index, row] of right.rows.entries()) {
    const key = row[rightKey]
    if (key === '') continue
    const matches = rightIndex.get(key)
    if (matches) matches.push(index)
    else rightIndex.set(key, [index])
  }

  const rows: string[][] = []
  const matchedRight = new Set<number>()
  const blankLeft = left.columns.map(() => '')
  const blankRight = right.columns.map(() => '')
  let units = rowUnits(columns)

  function append(leftRow: string[], rightRow: string[], size: number) {
    units += size
    if (rows.length >= outputRowLimit || units > outputUnitLimit) throw new CsvJoinError('outputLimit')
    rows.push([...leftRow, ...rightRow])
  }

  for (const row of left.rows) {
    const matches = rightIndex.get(row[leftKey])
    const size = rowUnits(row)
    if (matches) {
      for (const index of matches) {
        append(row, right.rows[index], size + rightSizes[index])
        if (mode === 'full') matchedRight.add(index)
      }
    } else if (mode !== 'inner') {
      append(row, blankRight, size + blankRight.length)
    }
  }

  if (mode === 'full') {
    for (const [index, row] of right.rows.entries()) {
      if (!matchedRight.has(index)) append(blankLeft, row, blankLeft.length + rightSizes[index])
    }
  }

  return { columns, rows }
}

export function exportCsvJoin(result: DataTable) {
  return Papa.unparse([result.columns, ...result.rows], {
    delimiter: ',',
    newline: '\r\n',
    escapeFormulae: spreadsheetFormula,
  })
}
