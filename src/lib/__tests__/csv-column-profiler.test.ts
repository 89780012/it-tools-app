import { describe, expect, it } from 'vitest'
import { csvProfileExample, csvProfileRowLimit, csvProfileTextLimit, profileCsv } from '../csv-column-profiler'
import { tableColumnLimit } from '../table-data'

describe('profileCsv', () => {
  it('counts filled, blank, distinct and repeated cells for each column in order', () => {
    expect(profileCsv(csvProfileExample, ',')).toEqual({
      ok: true,
      report: {
        delimiter: ',',
        rowCount: 5,
        columns: [
          { name: 'sku', filled: 5, blank: 0, distinct: 5, repeats: 0, topValues: ['001', '002', '003', '004', '005'].map(value => ({ value, count: 1 })) },
          { name: 'region', filled: 4, blank: 1, distinct: 2, repeats: 2, topValues: [{ value: 'North', count: 3 }, { value: 'South', count: 1 }] },
          { name: 'stock', filled: 4, blank: 1, distinct: 3, repeats: 1, topValues: [{ value: '8', count: 2 }, { value: '12', count: 1 }, { value: '0', count: 1 }] },
        ],
      },
    })
  })

  it('keeps case, leading zeroes and whitespace in nonblank values and breaks frequency ties by first appearance', () => {
    const source = 'header\nz\n0\n00\nZ\n" z"\ny\nZ\nz\n""\n"\t"\n\n'
    expect(profileCsv(source, ',')).toMatchObject({
      ok: true, report: { rowCount: 10, columns: [{
        filled: 8, blank: 2, distinct: 6, repeats: 2,
        topValues: [
          { value: 'z', count: 2 }, { value: 'Z', count: 2 }, { value: '0', count: 1 },
          { value: '00', count: 1 }, { value: ' z', count: 1 },
        ],
      }] },
    })
  })

  it('reads quoted delimited cells and multiline records with BOM and CRLF', () => {
    expect(profileCsv('\uFEFFitem;note\r\n"bag;large";"line 1\r\nline ""2"""\r\n', ';')).toMatchObject({
      ok: true, report: { delimiter: ';', rowCount: 1, columns: [
        { topValues: [{ value: 'bag;large', count: 1 }] },
        { topValues: [{ value: 'line 1\r\nline "2"', count: 1 }] },
      ] },
    })
    expect(profileCsv('a\tb\nx\t\n', '\t')).toMatchObject({
      ok: true, report: { delimiter: '\t', rowCount: 1, columns: [
        { name: 'a', filled: 1 }, { name: 'b', blank: 1, topValues: [] },
      ] },
    })
  })

  it('accepts headers without data and treats object property names as literal cells', () => {
    expect(profileCsv('item', ',')).toEqual({ ok: true, report: {
      delimiter: ',', rowCount: 0,
      columns: [{ name: 'item', filled: 0, blank: 0, distinct: 0, repeats: 0, topValues: [] }],
    } })
    expect(profileCsv('__proto__,constructor\na,__proto__\na,__proto__', ',')).toMatchObject({
      ok: true, report: { columns: [
        { name: '__proto__', repeats: 1 },
        { name: 'constructor', topValues: [{ value: '__proto__', count: 2 }] },
      ] },
    })
  })

  it.each([
    ['\uFEFF\n\t\n', 'required'],
    ['a,b\n"unfinished,b', 'syntax'],
    ['a,b\nx', 'shape'],
    ['a,b\nx,y,z', 'shape'],
    ['a,a\nx,y', 'shape'],
    ['a," "\nx,y', 'shape'],
  ])('reports an error for %j', (source, error) => {
    expect(profileCsv(source, ',')).toEqual({ ok: false, error })
  })

  it('accepts the text, record and column limits and rejects the next unit', () => {
    const text = 'a\n' + 'x'.repeat(csvProfileTextLimit - 2)
    expect(profileCsv(text, ',').ok).toBe(true)
    expect(profileCsv(text + 'x', ',')).toEqual({ ok: false, error: 'textLimit' })
    const rows = 'a' + '\nx'.repeat(csvProfileRowLimit)
    expect(profileCsv(rows, ',')).toMatchObject({ ok: true, report: { rowCount: csvProfileRowLimit } })
    expect(profileCsv(rows + '\nx', ',')).toEqual({ ok: false, error: 'tableLimit' })
    const columns = Array.from({ length: tableColumnLimit }, (_, index) => `c${index}`).join(',')
    expect(profileCsv(columns, ',').ok).toBe(true)
    expect(profileCsv(columns + ',extra', ',')).toEqual({ ok: false, error: 'tableLimit' })
  })
})
