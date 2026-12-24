import { describe, expect, it } from 'vitest'
import { convertFixedWidthToCsv, fixedWidthLimits } from '../fixed-width-to-csv'

describe('convertFixedWidthToCsv', () => {
  it('uses code-point widths and quotes headers and fields, preserving leading zeros', () => {
    const layout = '名: 3\r\n"数量": 4\n Lot, ID: 4'
    const source = '漢😀 0012R,4 \r\n🚲e\u03010003B"12\r\n'
    expect(convertFixedWidthToCsv(layout, source, true)).toEqual({
      ok: true,
      csv: '"名","""数量""","Lot, ID"\r\n"漢😀","0012","R,4"\r\n"🚲e\u0301","0003","B""12"',
      rows: 2,
      columns: 3,
    })
  })

  it('only trims trailing ASCII spaces, and encodes an all-padding field as an empty CSV record', () => {
    const source = ' X　\t \r     '
    expect(convertFixedWidthToCsv('Label:5', source, true)).toMatchObject({
      ok: true, csv: '"Label"\r\n" X　\t"\r\n""',
    })
    expect(convertFixedWidthToCsv('Label:5', source, false)).toMatchObject({
      ok: true, csv: '"Label"\r\n" X　\t "\r\n"     "',
    })
  })

  it.each(['SKU 3', 'SKU:0', ':3', 'SKU:-3', 'SKU:2.5'])('reports invalid definition %s by its physical line', definition => {
    expect(convertFixedWidthToCsv(`ID:4\r\n\r\n${definition}`, '1234', true)).toEqual({
      ok: false, issue: { field: 'layout', code: 'definition', values: { line: 3 } },
    })
  })

  it('detects duplicate trimmed names and accepts case-distinct names', () => {
    expect(convertFixedWidthToCsv('A:1\n A :2', '123', true)).toEqual({
      ok: false, issue: { field: 'layout', code: 'duplicate', values: { line: 2 } },
    })
    expect(convertFixedWidthToCsv('A:1\na:2', '123', true)).toMatchObject({ ok: true, csv: '"A","a"\r\n"1","23"' })
  })

  it.each([
    { source: 'ok\n\nx', line: 2, actual: 0 },
    { source: 'ok\rshort', line: 2, actual: 5 },
    { source: 'a😀\r\nb', line: 2, actual: 1 },
    { source: 'ok\r\n\r\n', line: 2, actual: 0 },
  ])('rejects the first record of the wrong width in $source', ({ source, line, actual }) => {
    expect(convertFixedWidthToCsv('ID:2', source, false)).toEqual({
      ok: false, issue: { field: 'source', code: 'width', values: { line, actual, expected: 2 } },
    })
  })

  it('requires both a column definition and a record', () => {
    expect(convertFixedWidthToCsv(' \r\n ', 'A', true)).toEqual({ ok: false, issue: { field: 'layout', code: 'required' } })
    expect(convertFixedWidthToCsv('A:1', '', true)).toEqual({ ok: false, issue: { field: 'source', code: 'required' } })
  })

  it('accepts maximum layout, record, source and column widths and rejects input beyond the bounds', () => {
    const { layout, source, columns, rows, width } = fixedWidthLimits
    const paddedDefinition = ' '.repeat(layout - 'A:1'.length) + 'A:1'
    expect(convertFixedWidthToCsv(paddedDefinition, 'A', true)).toMatchObject({ ok: true })
    expect(convertFixedWidthToCsv(` ${paddedDefinition}`, 'A', true)).toMatchObject({ issue: { field: 'layout', code: 'length' } })

    const fullSource = ('A'.repeat(source / rows - 1) + '\n').repeat(rows)
    expect(convertFixedWidthToCsv('Col:39', fullSource, true)).toMatchObject({ ok: true, rows })
    expect(convertFixedWidthToCsv('Col:39', fullSource + 'A', true)).toMatchObject({ issue: { field: 'source', code: 'length' } })
    expect(convertFixedWidthToCsv('Col:1', 'A\n'.repeat(rows + 1), true)).toMatchObject({ issue: { field: 'source', code: 'rows' } })

    const definitions = Array.from({ length: columns }, (_, index) => `Col${index}:1`).join('\n')
    expect(convertFixedWidthToCsv(definitions, 'A'.repeat(columns), true)).toMatchObject({ ok: true, columns })
    expect(convertFixedWidthToCsv(definitions + '\nExtra:1', 'A', true)).toMatchObject({ issue: { field: 'layout', code: 'columns', values: { line: columns + 1 } } })
    expect(convertFixedWidthToCsv(`Col:${width}`, 'A'.repeat(width), true)).toMatchObject({ ok: true })
    expect(convertFixedWidthToCsv(`Col:${width}\nExtra:1`, 'A', true)).toMatchObject({ issue: { field: 'layout', code: 'width', values: { line: 2 } } })
  })
})
