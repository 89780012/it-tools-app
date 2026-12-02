import { describe, expect, it } from 'vitest'
import { CsvSplitError, splitCsv, type CsvSplitErrorCode } from '../csv-splitter'
import { parseTable } from '../table-data'

describe('splitCsv', () => {
  it('keeps multiline fields, order, duplicate data, and headers in each part', () => {
    const source = '\uFEFFid,note\r\n001,"first\r\nsecond"\r\n\r\n002,"He said ""hi"""\r\n001,=A1\r\n001,=A1\r\n003,\r\n'
    const result = splitCsv(source, ',', '2')
    expect(result.recordCount).toBe(5)
    expect(result.parts.map(({ filename, firstRecord, lastRecord }) => [filename, firstRecord, lastRecord])).toEqual([
      ['part-001.csv', 1, 2], ['part-002.csv', 3, 4], ['part-003.csv', 5, 5],
    ])
    expect(result.parts.map(part => parseTable(part.text, ','))).toEqual([
      { columns: ['id', 'note'], rows: [['001', 'first\r\nsecond'], ['002', 'He said "hi"']] },
      { columns: ['id', 'note'], rows: [['001', '=A1'], ['001', '=A1']] },
      { columns: ['id', 'note'], rows: [['003', '']] },
    ])
  })

  it('keeps the selected delimiter, quoted empty records and space-only values', () => {
    const { parts } = splitCsv('name;notes\n"A; B";東京\n"";" "', ';', '2')
    expect(parts.map(part => part.text)).toEqual(['name;notes\r\n"A; B";東京\r\n"";" "'])
    expect(splitCsv('header\n\n""\n ', ',', '3').parts[0]?.text).toBe('header\r\n""\r\n" "')
  })

  it('caps preview rows and UTF-16 units while preserving full downloads', () => {
    const input = `header\n${'x\n'.repeat(10)}last`
    const { parts: [part] } = splitCsv(input, ',', '11')
    expect(part.preview.split('\r\n')).toHaveLength(11)
    expect(part.preview).not.toContain('last')
    expect(part.text.endsWith('last')).toBe(true)
    const { parts: [longPart] } = splitCsv(`h\n${'x'.repeat(11_996)}🙂finish`, ',', '1')
    expect(longPart.preview).toHaveLength(11_999)
    expect(longPart.text.endsWith('🙂finish')).toBe(true)
  })

  it.each<[string, string, CsvSplitErrorCode]>([
    ['', '1', 'empty'], ['id\n', '1', 'noRecords'], ['id,note\n1,"open', '1', 'invalid'],
    ['id,id\n1,2', '1', 'columns'], ['id,\n1,2', '1', 'columns'], ['id,note\n1', '1', 'columns'],
    ['id\n1', '0', 'batchSize'], ['id\n1', '1.2', 'batchSize'], ['id\n1', '3e2', 'batchSize'],
    ['id\n1', '50001', 'batchSize'], ['id\n1', '', 'batchSize'],
  ])('reports the expected error for %j with a batch size of %j', (source, size, code) => {
    expect(() => splitCsv(source, ',', size)).toThrow(new CsvSplitError(code))
  })

  it('accepts 200 parts and rejects the 201st', () => {
    const source = `id\n${'test\n'.repeat(201)}`
    expect(splitCsv(source.slice(0, -5), ',', '1').parts.at(-1)?.filename).toBe('part-200.csv')
    expect(() => splitCsv(source, ',', '1')).toThrow(new CsvSplitError('tooManyParts'))
  })

  it('bounds input, record count, column count and repeated header output', () => {
    expect(splitCsv(`id\n${'x'.repeat(999_997)}`, ',', '50000').recordCount).toBe(1)
    expect(() => splitCsv(`id\n${'x'.repeat(999_998)}`, ',', '50000')).toThrow(new CsvSplitError('length'))
    expect(splitCsv(`id\n${'x\n'.repeat(50_000)}`, ',', '50000').recordCount).toBe(50_000)
    expect(() => splitCsv(`id\n${'x\n'.repeat(50_001)}`, ',', '50000')).toThrow(new CsvSplitError('size'))
    const columns = Array.from({ length: 201 }, (_, index) => String(index))
    expect(() => splitCsv(`${columns.join(',')}\n${columns.join(',')}`, ',', '1')).toThrow(new CsvSplitError('size'))
    expect(() => splitCsv(`${'x'.repeat(20_000)}\n${'test\n'.repeat(100)}`, ',', '1')).toThrow(new CsvSplitError('outputLimit'))
  })
})
