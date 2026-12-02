import { exportTable, parseTable } from './table-data'

const sourceLimit = 1_000_000
const outputLimit = 2_000_000
const partLimit = 200
const rowsLimit = 50_000
const previewRows = 10
const previewUnits = 12_000

export const csvFileByteLimit = 3 * sourceLimit + 3
export type CsvSplitDelimiter = ',' | ';'

export type CsvSplitErrorCode = 'batchSize' | 'empty' | 'length' | 'invalid' | 'columns' | 'size' | 'noRecords' | 'tooManyParts' | 'outputLimit'

export class CsvSplitError extends Error {
  constructor(readonly code: CsvSplitErrorCode) {
    super(code)
  }
}

interface CsvPart {
  filename: string
  firstRecord: number
  lastRecord: number
  text: string
  preview: string
}

export function splitCsv(source: string, delimiter: CsvSplitDelimiter, batchSize: string) {
  const recordsPerPart = Number(batchSize)
  if (!/^\d+$/.test(batchSize) || recordsPerPart < 1 || recordsPerPart > rowsLimit) {
    throw new CsvSplitError('batchSize')
  }
  if (source.length > sourceLimit) throw new CsvSplitError('length')
  if (!source.trim()) throw new CsvSplitError('empty')

  let table: ReturnType<typeof parseTable>
  try {
    table = parseTable(source, delimiter)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    switch (error.message) {
      case 'columns': throw new CsvSplitError('columns')
      case 'tooLarge': throw new CsvSplitError('size')
      case 'invalid': throw new CsvSplitError('invalid')
      default: throw error
    }
  }

  const { columns, rows } = table
  const partCount = Math.ceil(rows.length / recordsPerPart)
  if (partCount === 0) throw new CsvSplitError('noRecords')
  if (partCount > partLimit) throw new CsvSplitError('tooManyParts')

  const parts: CsvPart[] = []
  let outputUnits = 0
  for (let start = 0; start < rows.length; start += recordsPerPart) {
    const partRows = rows.slice(start, start + recordsPerPart)
    const text = exportTable({ columns, rows: partRows }, delimiter)
    outputUnits += text.length
    if (outputUnits > outputLimit) throw new CsvSplitError('outputLimit')
    const preview = partRows.length <= previewRows
      ? text
      : exportTable({ columns, rows: partRows.slice(0, previewRows) }, delimiter)
    parts.push({
      filename: `part-${String(parts.length + 1).padStart(3, '0')}.csv`,
      firstRecord: start + 1,
      lastRecord: start + partRows.length,
      text,
      preview: preview.slice(0, previewUnits).replace(/[\uD800-\uDBFF]$/, ''),
    })
  }
  return { recordCount: rows.length, parts }
}
