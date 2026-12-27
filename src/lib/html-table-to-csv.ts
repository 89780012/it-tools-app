import Papa from 'papaparse'

export const tableCsvLimits = { html: 250_000, rows: 1_000, columns: 100 } as const

export const tableCsvExample = `<table>
  <thead>
    <tr><th rowspan="2">Item</th><th colspan="2">Stock</th></tr>
    <tr><th>Online</th><th>Store</th></tr>
  </thead>
  <tbody>
    <tr><td>Tea &amp; mint</td><td>12</td><td>4</td></tr>
    <tr><td>Cup, "small"</td><td>8</td><td>3</td></tr>
  </tbody>
</table>
<table>
  <tr><th>Warehouse</th><th>Region</th></tr>
  <tr><td>A01</td><td>East</td></tr>
</table>`

type TableCsvError =
  | { ok: false; field: 'html'; code: 'required' | 'length' | 'noTable' }
  | { ok: false; field: 'table'; code: 'tableNumber'; tableCount: number }
  | { ok: false; field: 'table'; code: 'empty' | 'rows' }
  | { ok: false; field: 'table'; code: 'columns' | 'overlap'; row: number }

type TableCsvResult = TableCsvError | {
  ok: true
  table: number
  tableCount: number
  rows: number
  columns: number
  csv: string
}

const ignoredElements = 'table, script, style, noscript, template'
const blockElements = 'address, article, blockquote, dd, div, dl, dt, h1, h2, h3, h4, h5, h6, li, ol, p, pre, section, ul'
const formulaPrefix = /^[\s\u200B-\u200D]*[=+\-@＝＋－＠]/u

function readCell(cell: HTMLTableCellElement): string {
  for (const element of cell.querySelectorAll(ignoredElements)) element.remove()
  for (const element of cell.querySelectorAll('br, hr')) element.replaceWith(' ')
  for (const element of cell.querySelectorAll(blockElements)) {
    element.before(' ')
    element.after(' ')
  }
  return (cell.textContent ?? '').replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '')
}

export function convertHtmlTableToCsv(html: string, tableNumber: string, protectFormulas: boolean): TableCsvResult {
  if (html.length > tableCsvLimits.html) return { ok: false, field: 'html', code: 'length' }
  if (!html.trim()) return { ok: false, field: 'html', code: 'required' }

  // Parse into inert template contents and extract text without mounting the supplied markup.
  const template = document.createElement('template')
  template.innerHTML = html
  const tables = template.content.querySelectorAll<HTMLTableElement>('table:not(table table)')
  const tableCount = tables.length
  if (!tableCount) return { ok: false, field: 'html', code: 'noTable' }

  const requestedTable = tableNumber.trim()
  const table = Number(requestedTable)
  if (!/^[0-9]+$/.test(requestedTable) || table < 1 || table > tableCount) {
    return { ok: false, field: 'table', code: 'tableNumber', tableCount }
  }
  const rows = tables[table - 1].rows
  if (rows.length > tableCsvLimits.rows) return { ok: false, field: 'table', code: 'rows' }

  // Undefined slots are free. Empty strings reserve slots covered by another cell.
  const grid: string[][] = Array.from({ length: rows.length }, () => [])
  let columns = 0
  let groupEnd = 0
  for (let row = 0; row < rows.length; row++) {
    if (row === groupEnd) {
      groupEnd++
      while (groupEnd < rows.length && rows[groupEnd].parentElement === rows[row].parentElement) groupEnd++
    }
    let column = 0
    for (const cell of rows[row].cells) {
      while (grid[row][column] !== undefined) column++
      const endColumn = column + cell.colSpan
      if (endColumn > tableCsvLimits.columns) return { ok: false, field: 'table', code: 'columns', row: row + 1 }
      // A zero rowspan extends to the end of the current row group.
      const endRow = cell.rowSpan === 0 ? groupEnd : Math.min(row + cell.rowSpan, groupEnd)
      for (let r = row; r < endRow; r++) {
        for (let c = column; c < endColumn; c++) {
          if (grid[r][c] !== undefined) return { ok: false, field: 'table', code: 'overlap', row: row + 1 }
          grid[r][c] = ''
        }
      }
      grid[row][column] = readCell(cell)
      columns = Math.max(columns, endColumn)
      column = endColumn
    }
  }
  if (!columns) return { ok: false, field: 'table', code: 'empty' }

  const records = grid.map(row => Array.from({ length: columns }, (_, column) => row[column] ?? ''))
  const csv = Papa.unparse(records, {
    delimiter: ',', newline: '\r\n', quotes: true, escapeFormulae: protectFormulas ? formulaPrefix : false,
  })
  return { ok: true, table, tableCount, rows: rows.length, columns, csv }
}
