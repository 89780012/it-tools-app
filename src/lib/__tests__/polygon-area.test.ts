import { describe, expect, it } from 'vitest'
import { calculatePolygonArea, polygonExample, polygonLimits } from '../polygon-area'

const triangle = '0,0\n3,0\n0,4'

describe('planar polygon measurements', () => {
  it('closes an open right triangle and measures its filled area', () => {
    expect(calculatePolygonArea(triangle)).toEqual({
      ok: true,
      report: {
        vertices: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0, y: 4 }],
        vertexCount: 3, area: '6', perimeter: 12,
        centroid: { x: 1, y: 4 / 3 }, orientation: 'counterclockwise',
      },
    })
  })

  it('keeps concave area and centroid constant when reversing the winding', () => {
    const reversed = polygonExample.split('\n').reverse().join('\n')
    for (const [source, orientation] of [[polygonExample, 'counterclockwise'], [reversed, 'clockwise']]) {
      expect(calculatePolygonArea(source)).toMatchObject({
        ok: true, report: { vertexCount: 6, area: '18', perimeter: 22, centroid: { x: 7 / 3, y: 11 / 6 }, orientation },
      })
    }
  })

  it('preserves half a square micro-unit near the maximum coordinates', () => {
    expect(calculatePolygonArea('999999.999999,999999.999999\n1000000,999999.999999\n999999.999999,1000000'))
      .toMatchObject({ ok: true, report: { area: '0.0000000000005', orientation: 'counterclockwise' } })
  })

  it('supports negative coordinates at the limit and keeps trillion-scale area exact', () => {
    expect(calculatePolygonArea('-1000000,-1000000\n1000000,-1000000\n1000000,1000000\n-1000000,1000000'))
      .toMatchObject({ ok: true, report: { area: '4000000000000', perimeter: 8_000_000, centroid: { x: 0, y: 0 } } })
  })

  it('reads localized digits and a typographic minus while keeping commas as separators', () => {
    expect(calculatePolygonArea('−١.٥,०\r\n +.٥, ０\r\n −١.٥, ２')).toMatchObject({
      ok: true, report: { vertices: [{ x: -1.5, y: 0 }, { x: 0.5, y: 0 }, { x: -1.5, y: 2 }], area: '2' },
    })
  })

  it('accepts a centroid outside a U-shaped outline', () => {
    expect(calculatePolygonArea('0,0\n4,0\n4,4\n3,4\n3,1\n1,1\n1,4\n0,4'))
      .toMatchObject({ ok: true, report: { area: '10', centroid: { x: 2, y: 1.7 } } })
  })

  it.each([
    ['', { error: 'tooFew' }],
    ['0,0\n3,0\n0,0', { error: 'tooFew' }],
    ['0,0\n1,1\n2,2', { error: 'collinear' }],
    ['0,0\n\n3,0\n0.0000001,4', { error: 'format', line: 4 }],
    ['0,0\n3 0\n0,4', { error: 'format', line: 2 }],
    ['0,0\n0,3,0\n0,4', { error: 'format', line: 2 }],
    ['0,0\n3,0\n0,4e0', { error: 'format', line: 3 }],
    ['0,0\n3,0\n0,1000000.000001', { error: 'range', line: 3 }],
    ['0,0\n3,0\n0,4\n-0,+0.000\n0,0', { error: 'duplicate', line: 4, other: 1 }],
    ['0,0\n\n4,4\n0,4\n4,0', { error: 'intersection', line: 1, other: 4 }],
    ['0,0\n4,0\n4,4\n2,0\n0,4', { error: 'intersection', line: 1, other: 3 }],
    ['0,0\n4,0\n2,0\n0,4', { error: 'backtracking', line: 2 }],
    ['0,0\n2,0\n2,2\n1,0', { error: 'backtracking', line: 1 }],
  ])('rejects an invalid polygon %j', (source, issue) => {
    expect(calculatePolygonArea(source)).toEqual({ ok: false, ...issue })
  })

  it('allows 500 unique vertices plus one closing point and retains straight intermediate vertices', () => {
    const { vertices } = polygonLimits
    const source = (count: number) =>
      [...Array.from({ length: count - 2 }, (_, x) => `${x},0`), `${count - 3},1`, '0,1'].join('\n')
    expect(calculatePolygonArea(`${source(vertices)}\n0,0`)).toMatchObject({
      ok: true, report: { vertexCount: vertices, area: '497' },
    })
    expect(calculatePolygonArea(source(vertices + 1))).toEqual({ ok: false, error: 'vertexLimit' })
    expect(calculatePolygonArea(`${source(vertices + 1)}\n0,0`)).toEqual({ ok: false, error: 'vertexLimit' })
  })

  it('checks the input length before discarding blank lines', () => {
    expect(calculatePolygonArea(triangle.padEnd(polygonLimits.characters))).toMatchObject({ ok: true })
    expect(calculatePolygonArea(triangle.padEnd(polygonLimits.characters + 1))).toEqual({ ok: false, error: 'textLimit' })
  })
})
