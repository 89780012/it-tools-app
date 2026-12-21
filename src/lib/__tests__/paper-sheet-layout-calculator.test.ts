import { describe, expect, it } from 'vitest'
import { calculatePaperLayout, paperLayoutExample, type PaperLayoutInput } from '../paper-sheet-layout-calculator'

const input = (overrides: Partial<PaperLayoutInput>) => ({ ...paperLayoutExample, ...overrides })

describe('calculatePaperLayout', () => {
  it('accounts for margins and both orientations on A4', () => {
    expect(calculatePaperLayout(paperLayoutExample)).toEqual({
      ok: true,
      report: {
        sheetWidthMm: 210, sheetHeightMm: 297, pieceWidthMm: 70, pieceHeightMm: 45, marginMm: 8, gapMm: 3,
        original: { columns: 2, rows: 5, count: 10 }, rotated: { columns: 4, rows: 3, count: 12 },
        bestOrientation: 'rotated',
      },
    })
  })

  it('fits exact fractional boundaries and requires a gap only between pieces', () => {
    const exact = input({ sheetWidth: '0.42', sheetHeight: '0.31', pieceWidth: '0.12', pieceHeight: '0.10', margin: '0.01', gap: '0.02' })
    expect(calculatePaperLayout(exact)).toMatchObject({
      ok: true,
      report: { original: { columns: 3, rows: 2, count: 6 }, rotated: { count: 6 }, bestOrientation: 'original' },
    })
    expect(calculatePaperLayout({ ...exact, sheetWidth: '0.41' })).toMatchObject({
      ok: true,
      report: { original: { columns: 2, count: 4 }, rotated: { count: 6 }, bestOrientation: 'rotated' },
    })
  })

  it('accepts localized decimal separators and digits without changing measured lengths', () => {
    expect(calculatePaperLayout(input({
      sheetWidth: ' ٢١٠٫٠٠ ', sheetHeight: '۲۹۷', pieceWidth: '७०,००', pieceHeight: '４５．００', margin: '８', gap: '3,0',
    }))).toEqual(calculatePaperLayout(paperLayoutExample))
  })

  it('returns zero when both orientations fail, and handles maximum grid counts with zero spacing', () => {
    expect(calculatePaperLayout(input({ pieceWidth: '298' }))).toMatchObject({
      ok: true, report: { original: { count: 0 }, rotated: { count: 0 }, bestOrientation: null },
    })
    expect(calculatePaperLayout(input({
      sheetWidth: '5000', sheetHeight: '5000', pieceWidth: '.01', pieceHeight: '.01', margin: '0', gap: '0',
    }))).toMatchObject({
      ok: true, report: { original: { columns: 500_000, rows: 500_000, count: 250_000_000_000 } },
    })
  })

  it('permits a single piece with no space for a gap around it', () => {
    expect(calculatePaperLayout(input({
      sheetWidth: '90', sheetHeight: '60', pieceWidth: '70', pieceHeight: '40', margin: '10', gap: '20',
    }))).toMatchObject({ ok: true, report: { original: { columns: 1, rows: 1, count: 1 }, rotated: { count: 0 } } })
  })

  it.each([
    [{ pieceWidth: ' ' }, 'required', 'pieceWidth'],
    [{ sheetWidth: '0' }, 'dimension', 'sheetWidth'],
    [{ pieceHeight: '0.001' }, 'dimension', 'pieceHeight'],
    [{ sheetHeight: '5,000' }, 'dimension', 'sheetHeight'],
    [{ pieceWidth: '5000.01' }, 'dimension', 'pieceWidth'],
    [{ gap: '-1' }, 'spacing', 'gap'],
    [{ gap: '1e2' }, 'spacing', 'gap'],
    [{ gap: '5001' }, 'spacing', 'gap'],
    [{ margin: '105' }, 'marginTooLarge', 'margin'],
  ] satisfies Array<[Partial<PaperLayoutInput>, string, string]>)(
    'rejects %o and identifies the relevant field', (overrides, error, field) => {
      expect(calculatePaperLayout(input(overrides))).toEqual({ ok: false, error, field })
    },
  )
})
