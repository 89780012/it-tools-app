import { describe, expect, it } from 'vitest'
import { convertSpreadsheetColumns } from '../spreadsheet-column-converter'

describe('convertSpreadsheetColumns', () => {
  it('converts both directions in a single batch and skips blank lines', () => {
    expect(convertSpreadsheetColumns(' a \r\n\r\n26\r27\nzz\n703\nXFD\n16384\nA')).toEqual({
      ok: true, output: '1\nZ\nAA\n702\nAAA\n16384\nXFD\n1', count: 8,
    })
  })

  it('converts inclusive range endpoints without expanding them', () => {
    expect(convertSpreadsheetColumns(' z : ab \n1:16384\nA:A\n702:704')).toEqual({
      ok: true, output: '26:28\nA:XFD\n1:1\nZZ:AAB', count: 4,
    })
  })

  it('round trips every supported column index', () => {
    for (let first = 1; first <= 16_384; first += 1_000) {
      const count = Math.min(1_000, 16_385 - first)
      const numbers = Array.from({ length: count }, (_, index) => first + index).join('\n')
      const labels = convertSpreadsheetColumns(numbers)
      expect(labels.ok).toBe(true)
      if (labels.ok) expect(convertSpreadsheetColumns(labels.output)).toEqual({ ok: true, output: numbers, count })
    }
  })

  it.each(['A1', 'Sheet1!A', '$A', 'Ａ', 'ß', '١', '001', '-1', '+1', '1.0', '1e2', 'A:2', 'A:', 'A::B', 'A B'])(
    'rejects unsupported syntax %s and reports the original line', source => {
      expect(convertSpreadsheetColumns(`A\n  \n${source}\nB`)).toEqual({ ok: false, code: 'format', line: 3 })
    },
  )

  it.each(['0', '16385', 'XFE', 'AAAA', '1:16385', '9'.repeat(400)])('rejects out-of-bounds input %s', source => {
    expect(convertSpreadsheetColumns(source)).toEqual({ ok: false, code: 'bounds', line: 1 })
  })

  it.each(['AA:Z', '27:26'])('rejects a reversed range %s', source => {
    expect(convertSpreadsheetColumns(source)).toEqual({ ok: false, code: 'order', line: 1 })
  })

  it('rejects blank batches and bounds physical lines and input length', () => {
    expect(convertSpreadsheetColumns('  \n \t\r ')).toEqual({ ok: false, code: 'empty' })
    expect(convertSpreadsheetColumns(`${'\n'.repeat(999)}A`)).toEqual({ ok: true, output: '1', count: 1 })
    expect(convertSpreadsheetColumns(`${'\n'.repeat(1_000)}A`)).toEqual({ ok: false, code: 'size' })
    expect(convertSpreadsheetColumns(`${' '.repeat(15_999)}A`)).toEqual({ ok: true, output: '1', count: 1 })
    expect(convertSpreadsheetColumns(`${' '.repeat(16_000)}A`)).toEqual({ ok: false, code: 'size' })
  })
})
