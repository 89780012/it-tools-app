import { describe, expect, it } from 'vitest'
import { readWideCsv, unpivotCsv } from '../csv-unpivot'
import { parseTable } from '../table-data'

const names: [string, string] = ['attribute', 'value']

describe('CSV unpivot', () => {
  it('preserves source row and column order, identifiers, quotes and empty values', () => {
    const source = '\uFEFFsku;Jan;region;Feb\r\n001;"a;b";"North\r\nEast";\r\n\r\n002;0;西;"he said ""hi"""'
    const result = unpivotCsv(readWideCsv(source, ';'), new Set([3, 1]), [' period ', 'total'], ';')
    expect(result.rowCount).toBe(4)
    expect(result.preview).toBe(result.text)
    expect(parseTable(result.text, ';')).toEqual({
      columns: ['sku', 'region', 'period', 'total'],
      rows: [
        ['001', 'North\r\nEast', 'Jan', 'a;b'],
        ['001', 'North\r\nEast', 'Feb', ''],
        ['002', '西', 'Jan', '0'],
        ['002', '西', 'Feb', 'he said "hi"'],
      ],
    })
  })

  it('can expand every column and use a former column name in the result', () => {
    const table = readWideCsv('a,b\n9007199254740993,000', ',')
    expect(unpivotCsv(table, new Set([0, 1]), ['a', 'b'], ',').text).toBe('a,b\r\na,9007199254740993\r\nb,000')
  })

  it.each([
    ['  ', 'empty'],
    ['a,b\n1,"unclosed', 'invalid'],
    ['a,a\n1,2', 'columns'],
    [' ,b\n1,2', 'columns'],
    ['a,b\n1', 'columns'],
    ['a,b\n\n', 'noRows'],
    ['x'.repeat(1_000_001), 'sourceLimit'],
    [Array.from({ length: 201 }, (_, index) => `col${index}`).join(','), 'tableLimit'],
    ['a\n' + 'b\n'.repeat(50_001), 'tableLimit'],
  ])('rejects input with error %s → %s', (source, code) => {
    expect(() => readWideCsv(source, ',')).toThrow(code)
  })

  it('rejects missing columns, unknown indices, and conflicting or invalid output names', () => {
    const table = readWideCsv('id,jan,feb\n001,3,6', ',')
    expect(() => unpivotCsv(table, new Set(), names, ',')).toThrow('selection')
    expect(() => unpivotCsv(table, new Set([1, 7]), names, ',')).toThrow('selection')
    const invalidNames: [string, string][] = [[' id ', 'value'], [' value ', 'value'], [' ', 'value'], ['x\ny', 'value']]
    for (const invalid of invalidNames) {
      expect(() => unpivotCsv(table, new Set([1]), invalid, ',')).toThrow('names')
    }
  })

  it('allows exactly 50,000 output records and rejects larger expansions', () => {
    const source = 'a,b\n' + '1,2\n'.repeat(25_000)
    const selected = new Set([0, 1])
    const result = unpivotCsv(readWideCsv(source, ','), selected, names, ',')
    expect(result.rowCount).toBe(50_000)
    expect(result.preview.split('\r\n')).toHaveLength(21)
    expect(result.text.split('\r\n')).toHaveLength(50_001)
    expect(() => unpivotCsv(readWideCsv(`${source}1,2`, ','), selected, names, ',')).toThrow('rowLimit')
  })

  it('enforces the output size with and without CSV quote escaping', () => {
    const selected = new Set([1, 2, 3, 4, 5])
    const header = 'id,a,b,c,d,e\n'
    const large = header + 'x'.repeat(410_000) + ',1,2,3,4,5'
    const escaped = header + '"'.repeat(420_002) + ',1,2,3,4,5'
    for (const source of [large, escaped]) {
      expect(() => unpivotCsv(readWideCsv(source, ','), selected, names, ',')).toThrow('outputLimit')
    }
  })

  it('shortens a wide preview without splitting a surrogate pair', () => {
    const prefix = 'id,attribute,value\r\n'
    const identifier = 'x'.repeat(11_999 - prefix.length) + '🌍'
    const result = unpivotCsv(readWideCsv(`id,a\n${identifier},1`, ','), new Set([1]), names, ',')
    expect(result.preview).toBe(prefix + identifier.slice(0, -2))
    expect(result.text).toBe(`${prefix}${identifier},a,1`)
  })
})
