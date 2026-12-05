import { describe, expect, it } from 'vitest'
import { generateGridAreas, gridAreasExample } from '@/lib/css-grid-areas-generator'

describe('generateGridAreas', () => {
  it('emits valid named-area rules in first appearance order, using one rule per area', () => {
    expect(generateGridAreas(gridAreasExample)).toEqual({
      ok: true,
      rows: [
        ['header', 'header', 'header'],
        ['nav', 'main', 'main'],
        ['nav', 'main', 'main'],
        ['footer', 'footer', '.'],
      ],
      names: ['header', 'nav', 'main', 'footer'],
      template: '"header header header" "nav main main" "nav main main" "footer footer ."',
      columns: 'repeat(3, minmax(0, 1fr))',
      css: [
        '.layout-grid {',
        '  display: grid;',
        '  grid-template-columns: repeat(3, minmax(0, 1fr));',
        '  grid-template-areas:',
        '    "header header header"',
        '    "nav main main"',
        '    "nav main main"',
        '    "footer footer .";',
        '  gap: 0.5rem;',
        '}',
        '',
        '.layout-grid > .header { grid-area: header; }',
        '',
        '.layout-grid > .nav { grid-area: nav; }',
        '',
        '.layout-grid > .main { grid-area: main; }',
        '',
        '.layout-grid > .footer { grid-area: footer; }',
        '',
      ].join('\n'),
    })
  })

  it('ignores blank lines, normalizes whitespace, and preserves separate case-sensitive names', () => {
    expect(generateGridAreas('\t\r\n Head\t head-2 \r  Head    _main\n')).toMatchObject({
      ok: true, template: '"Head head-2" "Head _main"', names: ['Head', 'head-2', '_main'],
    })
    expect(generateGridAreas('top Top')).toMatchObject({ ok: true, names: ['top', 'Top'] })
  })

  it('accepts a grid of empty cells and 12 by 12 grids', () => {
    expect(generateGridAreas('.')).toMatchObject({ ok: true, names: [], template: '"."' })
    const row = 'a '.repeat(11) + 'a'
    expect(generateGridAreas(Array(12).fill(row).join('\n'))).toMatchObject({ ok: true, names: ['a'] })
  })

  it.each(['a . a', 'a a\na b', 'a a a\na . a\na a a', 'a .\n. a'])(
    'rejects a nonrectangular occurrence of an area in %j',
    input => expect(generateGridAreas(input)).toEqual({ ok: false, error: 'rectangle', name: 'a' }),
  )

  it.each(['2nav', '-nav', 'spAn', 'Auto', 'Inherit', 'revert-layer', 'default', '..', 'café', 'a}', 'a"b', 'x'.repeat(33)])(
    'rejects unsupported area name %j and reports its physical line and column',
    name => expect(generateGridAreas(`x x\r\n\r\ny ${name}`)).toEqual({ ok: false, error: 'name', line: 3, column: 2 }),
  )

  it('enforces the width, height, name length and input length boundaries', () => {
    expect(generateGridAreas('x'.repeat(32))).toMatchObject({ ok: true })
    expect(generateGridAreas(' '.repeat(8191) + '.')).toMatchObject({ ok: true })
    expect(generateGridAreas(' '.repeat(8192) + '.')).toEqual({ ok: false, error: 'tooLong' })
    expect(generateGridAreas('\t\r\n ')).toEqual({ ok: false, error: 'empty' })
    expect(generateGridAreas('x x\n\n.')).toEqual({ ok: false, error: 'width', line: 3 })
    expect(generateGridAreas('\n' + '. '.repeat(13))).toEqual({ ok: false, error: 'columns', line: 2 })
    expect(generateGridAreas('.\n'.repeat(13))).toEqual({ ok: false, error: 'rows' })
  })
})
