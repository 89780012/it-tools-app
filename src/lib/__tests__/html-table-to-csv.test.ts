import { describe, expect, it } from 'vitest'
import { convertHtmlTableToCsv, tableCsvExample, tableCsvLimits } from '../html-table-to-csv'

describe('convertHtmlTableToCsv', () => {
  it('selects outer tables in document order and preserves multirow headers and CSV quoting', () => {
    expect(convertHtmlTableToCsv(tableCsvExample, '1', true)).toEqual({
      ok: true, table: 1, tableCount: 2, rows: 4, columns: 3,
      csv: '"Item","Stock",""\r\n"","Online","Store"\r\n"Tea & mint","12","4"\r\n"Cup, ""small""","8","3"',
    })
    expect(convertHtmlTableToCsv(tableCsvExample, ' 02 ', true)).toEqual({
      ok: true, table: 2, tableCount: 2, rows: 2, columns: 2,
      csv: '"Warehouse","Region"\r\n"A01","East"',
    })
  })

  it('ignores nested tables and non-content elements, decodes entities and normalizes whitespace', () => {
    const html = `<table><tr><td>  A<span>&amp;</span>B<br>C<div>D<i>E</i></div> F
      <table><tr><td>Nested</td></tr></table><script>Script</script><style>.a{}</style>
      <template><b>Template</b></template></td><td>&nbsp;東京🙂</td></tr></table>`
    expect(convertHtmlTableToCsv(html, '1', true)).toMatchObject({
      ok: true, tableCount: 1, csv: '"A&B C DE F","\u00a0東京🙂"',
    })
  })

  it('honors row groups, orders footers last and pads short or empty rows', () => {
    const html = `<table>
      <tfoot><tr><td>Foot</td></tr></tfoot>
      <thead><tr><th rowspan="9">Group</th><th>Value</th></tr></thead>
      <tbody><tr><td rowspan="0">A</td><td>1</td><td>Extra</td></tr><tr><td>2</td></tr><tr></tr></tbody>
      <tbody><tr><td>B</td><td>3</td></tr><tr></tr></tbody>
    </table>`
    expect(convertHtmlTableToCsv(html, '1', true)).toMatchObject({
      ok: true, rows: 7, columns: 3,
      csv: '"Group","Value",""\r\n"A","1","Extra"\r\n"","2",""\r\n"","",""\r\n"B","3",""\r\n"","",""\r\n"Foot","",""',
    })
  })

  it('can prefix formula-like text without changing ordinary fields or losing quoting', () => {
    const html = '<table><tr><td> =1+2 </td><td>&nbsp;＋1</td><td>-4</td><td>@name</td><td>001</td></tr></table>'
    expect(convertHtmlTableToCsv(html, '1', true)).toMatchObject({
      csv: `"'=1+2","'\u00a0＋1","'-4","'@name","001"`,
    })
    expect(convertHtmlTableToCsv(html, '1', false)).toMatchObject({
      csv: '"=1+2","\u00a0＋1","-4","@name","001"',
    })
  })

  it.each(['0', '3', '1e0', '1.1', '', '-1', '９'])('rejects invalid table numbers (%s)', table => {
    expect(convertHtmlTableToCsv(tableCsvExample, table, true))
      .toEqual({ ok: false, field: 'table', code: 'tableNumber', tableCount: 2 })
  })

  it.each([
    [' \n ', 'html', 'required'],
    ['<template><table><tr><td>Hidden</td></tr></table></template>', 'html', 'noTable'],
    ['<table><tr></tr></table>', 'table', 'empty'],
    ['<table><tr><td></td><td rowspan="2">A</td></tr><tr><td colspan="2">B</td></tr></table>', 'table', 'overlap'],
  ])('reports unusable input (%#)', (html, field, code) => {
    expect(convertHtmlTableToCsv(html, '1', true)).toMatchObject({ ok: false, field, code })
  })

  it('accepts exact resource limits and rejects overflow', () => {
    const row = `<tr><td colspan="${tableCsvLimits.columns}">A</td></tr>`
    const html = `<table>${row.repeat(tableCsvLimits.rows)}</table>`.padEnd(tableCsvLimits.html)
    expect(convertHtmlTableToCsv(html, '1', true)).toMatchObject({
      ok: true, rows: tableCsvLimits.rows, columns: tableCsvLimits.columns,
    })
    expect(convertHtmlTableToCsv(html + ' ', '1', true)).toMatchObject({ ok: false, code: 'length' })
    expect(convertHtmlTableToCsv(`<table>${row.repeat(tableCsvLimits.rows + 1)}</table>`, '1', true))
      .toMatchObject({ ok: false, code: 'rows' })
    expect(convertHtmlTableToCsv(`<table><tr><td>One</td></tr>${row.replace('</tr>', '<td>Overflow</td></tr>')}</table>`, '1', true))
      .toMatchObject({ ok: false, code: 'columns', row: 2 })
  })
})
