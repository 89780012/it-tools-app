import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { buildCsvPivot, exportCsvPivot, readPivotCsv } from '../csv-pivot-table'

describe('readPivotCsv', () => {
  it('reads a BOM, multiline quoted fields, escaped quotes and semicolon input', () => {
    expect(readPivotCsv('\uFEFFTeam;Status\r\n"Red; ""A""";"in\r\nprogress"\r\n\r\n;done', ';')).toEqual({
      columns: ['Team', 'Status'],
      rows: [['Red; "A"', 'in\r\nprogress'], ['', 'done']],
    })
    expect(readPivotCsv('A\tB\nleft\tright', '\t').rows).toEqual([['left', 'right']])
  })

  it.each([
    ['', 'empty'], ['A,B\n', 'noRows'], ['A,A\n1,2', 'columns'], ['A, \n1,2', 'columns'],
    ['A\n1', 'columns'], ['A,B\n1', 'columns'], ['A,B\n"1,2', 'invalid'],
    [Array.from({ length: 201 }, (_, index) => `Field${index}`).join(','), 'size'],
    [`A,B\n${',\n'.repeat(50_001)}`, 'size'],
  ])('rejects invalid input (%#)', (source, code) => {
    expect(() => readPivotCsv(source, ',')).toThrow(expect.objectContaining({ code }))
  })

  it('counts UTF-16 units at the input boundary', () => {
    const source = `A,B\n${'😀'.repeat(99_997)},x`
    expect(source).toHaveLength(200_000)
    expect(readPivotCsv(source, ',').rows).toHaveLength(1)
    expect(() => readPivotCsv(`${source}x`, ',')).toThrow(expect.objectContaining({ code: 'length' }))
  })
})

describe('buildCsvPivot', () => {
  it('counts repeated intersections in first-seen order and keeps exact labels', () => {
    const data = readPivotCsv('Team,Status\nWest,Open\nEast,Closed\nWest,Open\nwest,Open\n,Closed\n East,Closed', ',')
    expect(buildCsvPivot(data, 0, 1, 'count', -1)).toEqual({
      rows: ['West', 'East', 'west', '', ' East'], columns: ['Open', 'Closed'],
      cells: [[2, null], [null, 1], [1, null], [null, 1], [null, 1]],
      rowTotals: [2, 1, 1, 1, 1], columnTotals: [3, 3], total: 6,
    })
  })

  it('sums signed decimals and exponents, distinguishing zero from no records', () => {
    const data = readPivotCsv('Region,Quarter,Sales\nWest,Q2,-12.5\nWest,Q2,+.5e1\nEast,Q1, 1e2 \nEast,Q2,0', ',')
    expect(buildCsvPivot(data, 0, 1, 'sum', 2)).toEqual({
      rows: ['West', 'East'], columns: ['Q2', 'Q1'], cells: [[-7.5, null], [0, 100]],
      rowTotals: [-7.5, 100], columnTotals: [-7.5, 100], total: 92.5,
    })
  })

  it.each(['', 'words', '0x10', '1 000', '1,25', '$25', 'NaN', '1e309'])(
    'reports the logical record number for invalid values (%j)', value => {
      const data = readPivotCsv(`Team,Status,Value\n"First\nteam",Open,1\n\nNext,Done,"${value}"`, ',')
      expect(() => buildCsvPivot(data, 0, 1, 'sum', 2)).toThrow(expect.objectContaining({ code: 'number', record: 3 }))
    },
  )

  it('rejects duplicate or missing selections and numeric overflow', () => {
    const data = readPivotCsv('Team,State,Value\nEast,Q1,1e308\nWest,Q2,1e308', ',')
    for (const [row, column, value] of [[1, 1, 2], [3, 1, 2], [0, 1, -1]]) {
      expect(() => buildCsvPivot(data, row, column, 'sum', value)).toThrow(expect.objectContaining({ code: 'fields' }))
    }
    expect(() => buildCsvPivot(data, 0, 1, 'sum', 2)).toThrow(expect.objectContaining({ code: 'overflow', record: 3 }))
  })

  it('bounds each axis to 50 distinct labels', () => {
    const rows = Array.from({ length: 50 }, (_, index) => `row${index},column${index}`)
    const data = readPivotCsv(['Row,Column', ...rows].join('\n'), ',')
    const result = buildCsvPivot(data, 0, 1, 'count', -1)
    expect(result.cells).toHaveLength(50)
    expect(result.cells[49]).toHaveLength(50)
    expect(result.cells[49][49]).toBe(1)
    for (const record of [['extra', 'column0'], ['row0', 'extra']]) {
      expect(() => buildCsvPivot({ ...data, rows: [...data.rows, record] }, 0, 1, 'count', -1))
        .toThrow(expect.objectContaining({ code: 'groups' }))
    }
  })

  it('exports quoted labels, guards formula-like text and preserves negative sums as numbers', () => {
    const table = readPivotCsv('=Key,Quarter,Value\n" +team","Q,1",-4\nPlain,＝label,0\n,"Q,1",1', ',')
    const csv = exportCsvPivot(buildCsvPivot(table, 0, 1, 'sum', 2), table.columns[0], 'Total')
    expect(csv).toBe('"\'=Key","Q,1","\'＝label",Total\r\n"\' +team",-4,,-4\r\nPlain,,0,0\r\n,1,,1\r\nTotal,-3,0,-3')
    expect(Papa.parse<string[]>(csv).data.at(-1)).toEqual(['Total', '-3', '0', '-3'])
  })
})
