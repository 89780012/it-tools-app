import { describe, expect, it } from 'vitest'
import { validateSvgPath } from '../svg-path-length'

describe('SVG path input', () => {
  it('normalizes separators, exponent notation, and implicit arguments', () => {
    expect(validateSvgPath(' \n m1e2,3.5-7+.5,9,6 l1.e1.2 h2-3 V-4z  ', ' 010 ')).toEqual({
      ok: true,
      input: { path: 'm 100 3.5 -7 0.5 9 6 l 10 0.2 h 2 -3 V -4 z', intervals: 10 },
    })
  })

  it('preserves cubic and quadratic commands, smooth continuations, and compact arc flags', () => {
    expect(validateSvgPath('M0 0C5 5 10 10 15 15s3 2 4 2Q25 5 30 15T38 15a5 4 0 0110-2', '1')).toEqual({
      ok: true,
      input: {
        path: 'M 0 0 C 5 5 10 10 15 15 s 3 2 4 2 Q 25 5 30 15 T 38 15 a 5 4 0 0 1 10 -2',
        intervals: 1,
      },
    })
  })

  it.each([
    ['<path d="M0 0"/>', 1],
    ['X0 0', 1],
    ['L0 0', 1],
    ['M,0 0', 2],
    ['M0,,0', 4],
    ['M0 0 L4 ', 9],
    ['M0 0, L1 1', 7],
    ['M0 0z1 2', 6],
    ['M0 0 L1 2,', 11],
    ['M0 0 L1e 2', 8],
    ['M0 0 A10 10 0 0 2 20 0', 17],
    ['M0 0 A10 10 0 -1 1 20 0', 15],
  ])('rejects invalid syntax in %j at the first invalid character', (source, position) => {
    expect(validateSvgPath(source, '10')).toEqual({ ok: false, error: { code: 'syntax', field: 'path', position } })
  })

  it('rejects blank data, and accepts a move-only path', () => {
    expect(validateSvgPath(' \n\r\t ', '10')).toEqual({ ok: false, error: { code: 'empty', field: 'path' } })
    expect(validateSvgPath('M 2 3', '1')).toEqual({ ok: true, input: { path: 'M 2 3', intervals: 1 } })
  })

  it('bounds both the source and numeric arguments', () => {
    const source = 'M1000000 -1e6'.padEnd(12_000)
    expect(validateSvgPath(source, '100')).toMatchObject({ ok: true, input: { intervals: 100 } })
    expect(validateSvgPath(source + ' ', '10')).toEqual({ ok: false, error: { code: 'tooLong', field: 'path' } })
    for (const value of ['1000001', '-1000001', '1e999']) {
      expect(validateSvgPath(`M0 0 H${value}`, '1')).toEqual({
        ok: false, error: { code: 'range', field: 'path', position: 7 },
      })
    }
  })

  it.each(['', '0', '101', '-2', '+2', '2.5', '4e1', '0x10', '١٠'])('rejects invalid interval count %j', count => {
    expect(validateSvgPath('M0 0 L10 0', count)).toEqual({ ok: false, error: { code: 'intervals', field: 'intervals' } })
  })
})
