const MAX_INPUT = 8192
const MAX_TRACKS = 12
const areaName = /^[A-Za-z_][A-Za-z0-9_-]{0,31}$/
const reservedNames = new Set(['auto', 'span', 'default', 'inherit', 'initial', 'revert', 'revert-layer', 'unset'])

export const gridAreasExample = 'header header header\nnav main main\nnav main main\nfooter footer .'

type Bounds = { top: number; left: number; bottom: number; right: number; count: number }
type GridAreasFailure =
  | { ok: false; error: 'empty' | 'tooLong' | 'rows' }
  | { ok: false; error: 'columns' | 'width'; line: number }
  | { ok: false; error: 'name'; line: number; column: number }
  | { ok: false; error: 'rectangle'; name: string }

type GridAreasResult = GridAreasFailure | {
  ok: true
  rows: string[][]
  names: string[]
  template: string
  columns: string
  css: string
}

export function generateGridAreas(input: string): GridAreasResult {
  if (input.length > MAX_INPUT) return { ok: false, error: 'tooLong' }
  const rows: string[][] = []
  const boundsByName = new Map<string, Bounds>()

  for (const [index, source] of input.split(/\r\n|\n|\r/).entries()) {
    const trimmed = source.trim()
    if (!trimmed) continue
    if (rows.length === MAX_TRACKS) return { ok: false, error: 'rows' }
    const cells = trimmed.split(/\s+/)
    const line = index + 1
    if (cells.length > MAX_TRACKS) return { ok: false, error: 'columns', line }
    if (rows.length && cells.length !== rows[0].length) return { ok: false, error: 'width', line }

    const row = rows.length
    for (const [column, name] of cells.entries()) {
      if (name === '.') continue
      if (!areaName.test(name) || reservedNames.has(name.toLowerCase())) {
        return { ok: false, error: 'name', line, column: column + 1 }
      }
      const bounds = boundsByName.get(name)
      if (bounds) {
        bounds.left = Math.min(bounds.left, column)
        bounds.right = Math.max(bounds.right, column)
        bounds.bottom = row
        bounds.count++
      } else {
        boundsByName.set(name, { top: row, bottom: row, left: column, right: column, count: 1 })
      }
    }
    rows.push(cells)
  }
  if (!rows.length) return { ok: false, error: 'empty' }

  for (const [name, { top, left, bottom, right, count }] of boundsByName) {
    if (count !== (bottom - top + 1) * (right - left + 1)) {
      return { ok: false, error: 'rectangle', name }
    }
  }

  const names = [...boundsByName.keys()]
  const lines = rows.map(cells => `"${cells.join(' ')}"`)
  const columns = `repeat(${rows[0].length}, minmax(0, 1fr))`
  const css = [
    '.layout-grid {',
    '  display: grid;',
    `  grid-template-columns: ${columns};`,
    '  grid-template-areas:',
    `    ${lines.join('\n    ')};`,
    '  gap: 0.5rem;',
    '}',
    ...names.map(name => `\n.layout-grid > .${name} { grid-area: ${name}; }`),
    '',
  ].join('\n')
  return { ok: true, rows, names, template: lines.join(' '), columns, css }
}
