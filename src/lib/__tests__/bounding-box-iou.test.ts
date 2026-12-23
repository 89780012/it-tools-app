import { describe, expect, it } from 'vitest'
import { boxInputLimit, calculateBoxIou } from '../bounding-box-iou'

const unitBox = '0 0 1 1'

describe('bounding box intersection over union', () => {
  it('reports the overlap geometry and both areas for a partial overlap', () => {
    expect(calculateBoxIou('10 20 110 120', '60, 40, 160, 140')).toEqual({
      ok: true,
      report: {
        boxA: { xMin: 10, yMin: 20, xMax: 110, yMax: 120 },
        boxB: { xMin: 60, yMin: 40, xMax: 160, yMax: 140 },
        intersection: { xMin: 60, yMin: 40, xMax: 110, yMax: 120 },
        areaA: '10000', areaB: '10000', intersectionArea: '4000', unionArea: '16000', iou: 0.25,
      },
    })
  })

  it('uses continuous coordinates and symmetric areas for contained fractional boxes', () => {
    const outer = '-.5\t-.25 +1.5 +1.75'
    const inner = '0 .25 1 1.25'
    const metrics = { intersectionArea: '1', unionArea: '4', iou: 0.25 }
    expect(calculateBoxIou(outer, inner)).toMatchObject({ ok: true, report: { ...metrics, areaA: '4', areaB: '1' } })
    expect(calculateBoxIou(inner, outer)).toMatchObject({ ok: true, report: { ...metrics, areaA: '1', areaB: '4' } })
  })

  it.each(['1 0 2 1', '1 1 2 2', '2 1 3 2'])('reports zero overlap for %s', box => {
    expect(calculateBoxIou(unitBox, box)).toMatchObject({
      ok: true, report: { intersection: null, intersectionArea: '0', unionArea: '2', iou: 0 },
    })
  })

  it('gives identical boxes a score of one and accepts both coordinate endpoints', () => {
    const maximum = '-1000000 -1000000 1000000 1000000'
    expect(calculateBoxIou(maximum, maximum)).toMatchObject({
      ok: true, report: { intersectionArea: '4000000000000', unionArea: '4000000000000', iou: 1 },
    })
  })

  it('preserves the smallest area alongside trillion-scale values', () => {
    const almostFull = '-0 0 999999.999999 999999.999999'
    const tiny = '999999.999999 999999.999999 1000000 1000000'
    expect(calculateBoxIou(almostFull, tiny)).toMatchObject({
      ok: true, report: { areaB: '0.000000000001', unionArea: '999999999998.000000000002', iou: 0 },
    })
    const full = '0 0 1000000 1000000'
    const result = calculateBoxIou(full, tiny)
    expect(result).toMatchObject({
      ok: true, report: { intersectionArea: '0.000000000001', unionArea: '1000000000000' },
    })
    if (!result.ok) throw new Error(result.error)
    expect(result.report.iou / 1e-24).toBeCloseTo(1, 14)
  })

  it.each(['', '0 0 1', '0,,0,1,1', '0 0 1 1 extra', '0 0 1e0 1', '0 0 Infinity 1', '0 0 1.0000001 1', '0 0 + 1'])(
    'rejects invalid coordinate syntax in the correct box (%s)', source => {
      expect(calculateBoxIou(source, unitBox)).toEqual({ ok: false, field: 'a', error: 'format' })
      expect(calculateBoxIou(unitBox, source)).toEqual({ ok: false, field: 'b', error: 'format' })
    },
  )

  it.each(['0 0 0 1', '0 0 1 0', '1 0 0 1', '0 1 1 0'])('rejects coincident or reversed edges (%s)', source => {
    expect(calculateBoxIou(unitBox, source)).toEqual({ ok: false, field: 'b', error: 'edges' })
  })

  it.each(['-1000000.000001 0 0 1', '0 0 1000000.000001 1'])('rejects a coordinate outside the bounds (%s)', source => {
    expect(calculateBoxIou(source, unitBox)).toEqual({ ok: false, field: 'a', error: 'range' })
  })

  it('checks the input length before trimming or parsing it', () => {
    expect(calculateBoxIou(unitBox.padEnd(boxInputLimit), unitBox)).toMatchObject({ ok: true })
    expect(calculateBoxIou(unitBox, unitBox.padEnd(boxInputLimit + 1))).toEqual({
      ok: false, field: 'b', error: 'length',
    })
  })
})
