const lastColumn = 16_384
const maxLines = 1_000
const maxLength = 16_000
const letters = /^[A-Za-z]+$/
const digits = /^(0|[1-9][0-9]*)$/

type LineError = 'format' | 'bounds' | 'order'
type BatchResult =
  | { ok: true; output: string; count: number }
  | { ok: false; code: 'empty' | 'size' }
  | { ok: false; code: LineError; line: number }

function toNumber(label: string): number {
  if (label.length > 3) return lastColumn + 1
  let index = 0
  for (const letter of label.toUpperCase()) {
    index = index * 26 + letter.charCodeAt(0) - 64
  }
  return index
}

function toLabel(index: number): string {
  let label = ''
  while (index > 0) {
    index -= 1
    label = String.fromCharCode(65 + index % 26) + label
    index = Math.floor(index / 26)
  }
  return label
}

function convertLine(source: string): { value: string } | { code: LineError } {
  const parts = source.split(':').map(part => part.trim())
  if (parts.length > 2) return { code: 'format' }

  const fromLabels = parts.every(part => letters.test(part))
  if (!fromLabels && !parts.every(part => digits.test(part))) return { code: 'format' }

  const indices = parts.map(fromLabels ? toNumber : Number)
  if (indices.some(index => index < 1 || index > lastColumn)) return { code: 'bounds' }
  if (indices.length === 2 && indices[0] > indices[1]) return { code: 'order' }

  return { value: (fromLabels ? indices : indices.map(toLabel)).join(':') }
}

export function convertSpreadsheetColumns(source: string): BatchResult {
  if (source.length > maxLength) return { ok: false, code: 'size' }
  const lines = source.split(/\r\n|\n|\r/)
  if (lines.length > maxLines) return { ok: false, code: 'size' }

  const output: string[] = []
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue
    const result = convertLine(line)
    if ('code' in result) return { ok: false, code: result.code, line: index + 1 }
    output.push(result.value)
  }

  if (!output.length) return { ok: false, code: 'empty' }
  return { ok: true, output: output.join('\n'), count: output.length }
}
