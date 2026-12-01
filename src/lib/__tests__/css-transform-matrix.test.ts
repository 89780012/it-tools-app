import { describe, expect, it } from 'vitest'
import { applyCssTransform, CssTransformError, formatCssMatrix, parseCssTransform, parseTransformPoint } from '../css-transform-matrix'

describe('CSS 2D transform matrix', () => {
  it.each([
    [' \r\nNoNe\t ', 'matrix(1, 0, 0, 1, 0, 0)'],
    ['translate(40px, 20px) scale(2, 3) rotate(90deg)', 'matrix(0, 3, -2, 0, 40, 20)'],
    ['scale(2, 3)translate(40px, 20px)', 'matrix(2, 0, 0, 3, 80, 60)'],
    ['translateX(+2e1PX)\ntranslateY(-.5px) translate(0) scaleX(-2) scaleY(.5)', 'matrix(-2, 0, 0, 0.5, 20, -0.5)'],
    ['matrix(1, 2, 3, 4, 5, 6) matrix(2, 0, 0, 3, 10, 20)', 'matrix(2, 4, 9, 12, 75, 106)'],
    ['rotate(100grad)', 'matrix(0, 1, -1, 0, 0, 0)'],
    ['rotate(-0.25turn)', 'matrix(0, -1, 1, 0, 0, 0)'],
    ['rotate(1.5707963267948966rad)', 'matrix(0, 1, -1, 0, 0, 0)'],
    ['rotate(-360deg) scale(0)', 'matrix(0, 0, 0, 0, 0, 0)'],
    ['scale(1e-30)', 'matrix(1e-30, 0, 0, 1e-30, 0, 0)'],
  ])('converts %s', (source, expected) => {
    const matrix = parseCssTransform(source)
    expect(formatCssMatrix(matrix)).toBe(expected)
    expect(formatCssMatrix(parseCssTransform(expected))).toBe(expected)
  })

  it('handles skew on both axes and keeps combined skew distinct from sequential shears', () => {
    const combined = parseCssTransform('skew(45deg, -45deg)')
    expect(combined[0]).toBe(1)
    expect(combined[1]).toBeCloseTo(-1, 12)
    expect(combined[2]).toBeCloseTo(1, 12)
    expect(parseCssTransform('skew(45deg)')[1]).toBe(0)
    const sequential = parseCssTransform('skewX(45deg) skewY(-45deg)')
    expect(sequential[0]).toBeCloseTo(0, 12)
  })

  it.each([
    ['', 'empty', 1],
    [' \t\n', 'empty', 1],
    ['none rotate(0)', 'syntax', 1],
    ['transform: rotate(0);', 'syntax', 1],
    ['rotate(10deg', 'syntax', 1],
    [' rotate(0);', 'syntax', 11],
    ['none\u00a0', 'syntax', 1],
    ['scale(1)  rotateX(0)', 'function', 11],
    ['matrix3d(1)', 'function', 1],
    ['translate(var(--offset))', 'syntax', 1],
    ['translate(calc(2px + 3px))', 'syntax', 1],
    ['translate(5%)', 'arguments', 1],
    ['translate(3em)', 'arguments', 1],
    ['translate(3)', 'arguments', 1],
    ['translate(2px 3px)', 'arguments', 1],
    ['translate(0,)', 'arguments', 1],
    ['matrix(1, 0, 0, 1, 5px, 9)', 'arguments', 1],
    ['scale()', 'arguments', 1],
    ['scale(1, 2, 3)', 'arguments', 1],
    ['rotate(30)', 'arguments', 1],
    ['rotate(0constructor)', 'arguments', 1],
    ['scale(1e309)', 'overflow', 1],
    ['skewX(90deg)', 'overflow', 1],
    ['scale(1e308) scale(2)', 'overflow', 14],
  ])('reports %s as %s at position %i', (source, code, position) => {
    expect(() => parseCssTransform(source)).toThrow(expect.objectContaining({ code, position }))
  })

  it('accepts exactly 12,000 units and rejects the next unit', () => {
    const source = 'scale(1)'.repeat(1500)
    expect(parseCssTransform(source)).toEqual([1, 0, 0, 1, 0, 0])
    expect(() => parseCssTransform(`${source} `)).toThrow(expect.objectContaining({ code: 'length' }))
  })
})

describe('point mapping', () => {
  it('uses both columns and the offsets, with or without invertibility', () => {
    expect(applyCssTransform(parseCssTransform('matrix(1, 2, 3, 4, 5, 6)'), [10, 5])).toEqual([30, 46])
    expect(applyCssTransform(parseCssTransform('translate(5px, 6px) scale(0)'), [-10, 5])).toEqual([5, 6])
  })

  it('accepts a blank point, finite signed decimals, exponents and exactly 200 units', () => {
    expect(parseTransformPoint(' \n ')).toBeUndefined()
    expect(parseTransformPoint('-.5, +2E1')).toEqual([-0.5, 20])
    expect(parseTransformPoint('0,0'.padEnd(200))).toEqual([0, 0])
  })

  it.each(['0,0'.padEnd(201), '1 2', '1,2,3', '1,', '1px,2', '1,Infinity', '1e309,0'])('rejects malformed point %s', (source) => {
    expect(() => parseTransformPoint(source)).toThrow(expect.objectContaining({ code: 'point' }))
  })

  it('rejects transformed point overflow', () => {
    expect(() => applyCssTransform(parseCssTransform('scale(20)'), [1e308, 0])).toThrow(new CssTransformError('pointOverflow'))
  })
})
