import { describe, expect, it } from 'vitest'
import { compareCsvSnapshots, csvDiffExample, csvDiffRowLimit, csvDiffTextLimit, readCsvSnapshots } from '../csv-diff'
import { tableColumnLimit } from '../table-data'

function load(before: string, after: string, delimiter: ',' | ';' | '\t' = ',') {
  const result = readCsvSnapshots({ before, after }, delimiter)
  if (!result.ok) throw new Error(result.error)
  return result.snapshots
}

describe('CSV snapshot diff', () => {
  it('aligns reordered headers and reports added, removed, changed and unchanged records', () => {
    const snapshots = load(csvDiffExample.before, csvDiffExample.after)
    expect(compareCsvSnapshots(snapshots, new Set([1, 0]))).toEqual({
      report: {
        columns: ['sku', 'warehouse', 'stock'],
        keyColumns: ['sku', 'warehouse'],
        added: [{ key: ['004', 'East'], values: ['004', 'East', '5'] }],
        removed: [{ key: ['002', 'East'], values: ['002', 'East', '3'] }],
        changed: [{ key: ['001', 'East'], cells: [{ columnIndex: 2, before: '12', after: '16' }] }],
        unchanged: 2,
      },
    })
  })

  it('matches exact text and distinct composite keys with embedded delimiters', () => {
    const snapshots = load(
      '\uFEFFa;b;value\r\n"x;y";z;"one\r\ntwo"\r\nx;"y;z";007\r\nA;9;old\r\n"x ";z;space',
      'a;b;value\r\nx;"y;z";7\r\n"x;y";z;"one\r\ntwo"\r\na;9;new\r\nx;z;space',
      ';',
    )
    expect(compareCsvSnapshots(snapshots, new Set([0, 1]))).toMatchObject({
      report: {
        added: [{ key: ['a', '9'] }, { key: ['x', 'z'] }],
        removed: [{ key: ['A', '9'] }, { key: ['x ', 'z'] }],
        changed: [{ key: ['x', 'y;z'], cells: [{ columnIndex: 2, before: '007', after: '7' }] }],
        unchanged: 1,
      },
    })
  })

  it('accepts header-only snapshots and preserves quoted empty non-key cells', () => {
    const snapshots = load('id\tvalue', 'value\tid\n\n""\t0', '\t')
    expect(compareCsvSnapshots(snapshots, new Set([0]))).toMatchObject({
      report: { added: [{ key: ['0'], values: ['0', ''] }], removed: [], changed: [], unchanged: 0 },
    })
  })

  it('identifies the snapshot and data record numbers of ambiguous or missing keys', () => {
    const duplicates = load('id,note\n01,"a\nb"\n\n02,b\n01,c', 'id,note\n02,b')
    expect(compareCsvSnapshots(duplicates, new Set([0]))).toEqual({ error: 'duplicateKey', side: 'before', first: 1, row: 3 })
    const missing = load('id,note\n01,a', 'note,id\na,01\nb,')
    expect(compareCsvSnapshots(missing, new Set([0]))).toEqual({ error: 'emptyKey', side: 'after', row: 2 })
    expect(compareCsvSnapshots(missing, new Set())).toEqual({ error: 'selection' })
    expect(compareCsvSnapshots(missing, new Set([0, 2]))).toEqual({ error: 'selection' })
  })

  it.each([
    ['', 'id', 'empty', 'before'],
    ['id,note', 'id,note\n1,"unfinished', 'syntax', 'after'],
    ['id,id\n1,x', 'id', 'shape', 'before'],
    ['id,note', 'id,note\n1', 'shape', 'after'],
    ['id,note', 'id,Note', 'headers', 'after'],
    ['id', 'id,note', 'headers', 'after'],
  ])('rejects invalid table structure (%j vs. %j)', (before, after, error, side) => {
    expect(readCsvSnapshots({ before, after }, ',')).toEqual({ ok: false, error, side })
  })

  it('accepts limits inclusively and rejects oversized text, record counts and headers', () => {
    const before = `id\n${'a'.repeat(csvDiffTextLimit - 3)}`
    expect(readCsvSnapshots({ before, after: 'id' }, ',').ok).toBe(true)
    expect(readCsvSnapshots({ before: `${before}a`, after: 'id' }, ',')).toMatchObject({ error: 'textLimit', side: 'before' })
    const after = `id${'\nx'.repeat(csvDiffRowLimit)}`
    expect(readCsvSnapshots({ before: 'id', after }, ',').ok).toBe(true)
    expect(readCsvSnapshots({ before: 'id', after: `${after}\nx` }, ',')).toMatchObject({ error: 'tableLimit', side: 'after' })
    const columns = Array.from({ length: tableColumnLimit }, (_, index) => `c${index}`).join(',')
    expect(readCsvSnapshots({ before: columns, after: columns }, ',').ok).toBe(true)
    expect(readCsvSnapshots({ before: columns, after: `${columns},last` }, ',')).toMatchObject({ error: 'tableLimit', side: 'after' })
  })
})
