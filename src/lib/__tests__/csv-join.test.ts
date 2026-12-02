import { describe, expect, it } from 'vitest'
import { exportCsvJoin, joinCsvTables, readJoinTable } from '../csv-join'

const left = readJoinTable('item;sku\r\n"A; B";007\r\nC;007\r\nD;7\r\nE;\r\nF;X\r\nG; x', ';')
const right = readJoinTable('code;stock\r\n007;North\r\n007;South\r\n;Unknown\r\nx;East\r\n__proto__;West', ';')
const matches = [
  ['A; B', '007', '007', 'North'], ['A; B', '007', '007', 'South'],
  ['C', '007', '007', 'North'], ['C', '007', '007', 'South'],
]
const leftOnly = [['D', '7', '', ''], ['E', '', '', ''], ['F', 'X', '', ''], ['G', ' x', '', '']]

describe('CSV table joins', () => {
  it('matches exact nonempty keys, expands duplicates, and keeps stable order', () => {
    expect(joinCsvTables(left, right, 1, 0, 'inner')).toEqual({
      columns: ['left.item', 'left.sku', 'right.code', 'right.stock'],
      rows: matches,
    })
    expect(joinCsvTables(left, right, 1, 0, 'left').rows).toEqual([...matches, ...leftOnly])
    expect(joinCsvTables(left, right, 1, 0, 'full').rows).toEqual([
      ...matches, ...leftOnly, ['', '', '', 'Unknown'], ['', '', 'x', 'East'], ['', '', '__proto__', 'West'],
    ])
  })

  it('supports header-only tables and tab-separated keys such as __proto__', () => {
    const empty = readJoinTable('code\tsource', '\t')
    const values = readJoinTable('code\tsource\n__proto__\tlocal', '\t')
    expect(exportCsvJoin(joinCsvTables(empty, values, 0, 0, 'inner'))).toBe('left.code,left.source,right.code,right.source')
    expect(joinCsvTables(empty, values, 0, 0, 'full').rows).toEqual([['', '', '__proto__', 'local']])
    expect(joinCsvTables(values, values, 0, 0, 'inner').rows).toEqual([['__proto__', 'local', '__proto__', 'local']])
  })

  it('quotes CSV and escapes formula-like values without changing the preview data', () => {
    const source = readJoinTable('id,notes\n1,"one, two\n""quoted"""\n2,=1+2', ',')
    const lookup = readJoinTable('id,label\n1,ok\n2, ＋3', ',')
    const result = joinCsvTables(source, lookup, 0, 0, 'left')
    expect(result.rows[1]).toEqual(['2', '=1+2', '2', ' ＋3'])
    expect(exportCsvJoin(result)).toBe('left.id,left.notes,right.id,right.label\r\n1,"one, two\n""quoted""",1,ok\r\n2,"\'=1+2",2,"\' ＋3"')
  })

  it.each([
    [' \n', 'empty'],
    ['id,label\n1,"unclosed', 'invalid'],
    ['id,id\n1,2', 'columns'],
    ['id,label\n1', 'columns'],
    ['id, \n1,2', 'columns'],
    [`id\n${'😀'.repeat(100_000)}`, 'length'],
    [Array.from({ length: 201 }, (_, index) => `col${index}`).join(','), 'size'],
  ])('reports input error %s', (source, code) => {
    expect(() => readJoinTable(source, ',')).toThrow(expect.objectContaining({ code }))
  })

  it('rejects invalid key columns and bounds both row explosion and repeated long cells', () => {
    expect(() => joinCsvTables(left, right, -1, 0, 'inner')).toThrow(expect.objectContaining({ code: 'keys' }))
    const repeated = readJoinTable(`id\n${'a\n'.repeat(100)}`, ',')
    expect(joinCsvTables(repeated, repeated, 0, 0, 'inner').rows).toHaveLength(10_000)
    const extra = readJoinTable(`id\n${'a\n'.repeat(101)}`, ',')
    expect(() => joinCsvTables(extra, repeated, 0, 0, 'inner')).toThrow(expect.objectContaining({ code: 'outputLimit' }))
    const long = readJoinTable(`id,value\na,${'q'.repeat(5_000)}`, ',')
    expect(() => joinCsvTables(repeated, long, 0, 0, 'inner')).toThrow(expect.objectContaining({ code: 'outputLimit' }))
  })
})
