import Papa from 'papaparse'

export const fixedWidthLimits = {
  layout: 4_000,
  source: 200_000,
  columns: 50,
  width: 4_096,
  rows: 5_000,
} as const

type ValidationIssue =
  | { field: 'layout' | 'source'; code: 'required' | 'length'; values?: { limit: number } }
  | { field: 'layout'; code: 'definition' | 'duplicate'; values: { line: number } }
  | { field: 'layout'; code: 'columns' | 'width'; values: { line: number; limit: number } }
  | { field: 'source'; code: 'rows'; values: { limit: number } }
  | { field: 'source'; code: 'width'; values: { line: number; expected: number; actual: number } }

type Conversion =
  | { ok: false; issue: ValidationIssue }
  | { ok: true; csv: string; rows: number; columns: number }

export function convertFixedWidthToCsv(layout: string, source: string, trimPadding: boolean): Conversion {
  if (layout.length > fixedWidthLimits.layout) {
    return { ok: false, issue: { field: 'layout', code: 'length', values: { limit: fixedWidthLimits.layout } } }
  }
  if (source.length > fixedWidthLimits.source) {
    return { ok: false, issue: { field: 'source', code: 'length', values: { limit: fixedWidthLimits.source } } }
  }

  const columns = new Map<string, number>()
  let expected = 0
  for (const [index, raw] of layout.split(/\r\n|[\r\n]/).entries()) {
    const definition = raw.trim()
    if (!definition) continue
    const line = index + 1
    const match = /^([^:\p{Cc}]+):\s*([0-9]+)$/u.exec(definition)
    const header = match?.[1].trim()
    const width = Number(match?.[2])
    if (!header || !width) {
      return { ok: false, issue: { field: 'layout', code: 'definition', values: { line } } }
    }
    if (columns.has(header)) {
      return { ok: false, issue: { field: 'layout', code: 'duplicate', values: { line } } }
    }
    if (columns.size >= fixedWidthLimits.columns) {
      return { ok: false, issue: { field: 'layout', code: 'columns', values: { line, limit: fixedWidthLimits.columns } } }
    }
    expected += width
    if (expected > fixedWidthLimits.width) {
      return { ok: false, issue: { field: 'layout', code: 'width', values: { line, limit: fixedWidthLimits.width } } }
    }
    columns.set(header, width)
  }
  if (!columns.size) return { ok: false, issue: { field: 'layout', code: 'required' } }
  if (!source) return { ok: false, issue: { field: 'source', code: 'required' } }

  const lines = source.split(/\r\n|[\r\n]/)
  // A final line ending terminates the last record. A second one leaves a blank record.
  if (lines.at(-1) === '') lines.pop()
  if (lines.length > fixedWidthLimits.rows) {
    return { ok: false, issue: { field: 'source', code: 'rows', values: { limit: fixedWidthLimits.rows } } }
  }

  const widths = [...columns.values()]
  const records = [[...columns.keys()]]
  for (const [index, line] of lines.entries()) {
    // The iterator groups surrogate pairs into one code point.
    const characters = Array.from(line)
    if (characters.length !== expected) {
      return { ok: false, issue: { field: 'source', code: 'width', values: { line: index + 1, expected, actual: characters.length } } }
    }
    let start = 0
    const record = widths.map(width => {
      const end = start + width
      let contentEnd = end
      if (trimPadding) {
        while (contentEnd > start && characters[contentEnd - 1] === ' ') contentEnd--
      }
      const value = characters.slice(start, contentEnd).join('')
      start = end
      return value
    })
    records.push(record)
  }

  return {
    ok: true,
    csv: Papa.unparse(records, { delimiter: ',', newline: '\r\n', quotes: true }),
    rows: lines.length,
    columns: columns.size,
  }
}
