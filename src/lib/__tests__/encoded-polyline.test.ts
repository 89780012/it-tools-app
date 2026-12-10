import { describe, expect, it } from 'vitest'
import { decodePolyline, encodePolyline, polylineInputLimit, polylinePointLimit } from '../encoded-polyline'

const geoJSON = (coordinates: unknown) => ({ type: 'LineString', coordinates })
const sample = geoJSON([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])

describe('encoded polylines', () => {
  it.each([
    [5, '_p~iF~ps|U_ulLnnqC_mqNvxq`@'], // Google's published reference route.
    [6, '_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI'],
  ] as const)('matches the precision %d vector in both directions', (precision, encoded) => {
    expect(encodePolyline(JSON.stringify(sample), precision)).toEqual({ ok: true, value: encoded, count: 3 })
    expect(decodePolyline(` \n${encoded}\t `, precision)).toEqual({ ok: true, value: sample, count: 3 })
  })

  it('rounds decimal halves away from zero, including very small coordinates', () => {
    const source = '{"type":"LineString","coordinates":[[-1.234565,1.234565],[-5e-6,4.999e-6],[1.000004,-1.000004]]}'
    const encoded = encodePolyline(source, 5)
    expect(encoded.ok).toBe(true)
    if (encoded.ok) {
      expect(decodePolyline(encoded.value, 5)).toEqual({
        ok: true, value: geoJSON([[-1.23457, 1.23457], [-0.00001, 0], [1, -1]]), count: 3,
      })
    }
  })

  it('preserves ordering, repeated points, a raw backslash, and full-range E6 deltas', () => {
    const bounds = geoJSON([[180, 90], [-180, -90], [-180, -90], [180, 90], [0, 0]])
    const encoded = encodePolyline(JSON.stringify(bounds), 6)
    expect(encoded.ok).toBe(true)
    if (encoded.ok) expect(decodePolyline(encoded.value, 6)).toEqual({ ok: true, value: bounds, count: 5 })
    expect(decodePolyline('\\???', 5)).toEqual({
      ok: true, value: geoJSON([[0, -0.00015], [0, -0.00015]]), count: 2,
    })
  })

  it.each([
    [' ', { error: 'required' }],
    ['{]', { error: 'invalidJson' }],
    ['{"type":"Feature","geometry":{"type":"LineString","coordinates":[]}}', { error: 'lineString' }],
    [JSON.stringify(geoJSON([[0, 0]])), { error: 'pointMinimum' }],
    [JSON.stringify(geoJSON([[0, 0], [1, 2, 3]])), { error: 'position', index: 2 }],
    [JSON.stringify(geoJSON([[0, 0], ['1', 2]])), { error: 'position', index: 2 }],
    ['{"type":"LineString","coordinates":[[0,0],[1e999,1]]}', { error: 'position', index: 2 }],
    [JSON.stringify(geoJSON([[0, 0], [181, 0]])), { error: 'coordinateRange', index: 2 }],
    [JSON.stringify(geoJSON([[0, 0], [0, -91]])), { error: 'coordinateRange', index: 2 }],
  ])('reports an invalid GeoJSON input %s', (source, error) => {
    expect(encodePolyline(source, 5)).toEqual({ ok: false, ...error })
  })

  it.each([
    [' \n\t', { error: 'required' }],
    ['  ?✗??', { error: 'character', offset: 4 }],
    ['? ??', { error: 'character', offset: 2 }],
    ['??', { error: 'pointMinimum' }],
    ['???', { error: 'incomplete', offset: 4 }],
    ['??_?', { error: 'invalidDelta', offset: 3 }],
    ['??_', { error: 'incomplete', offset: 3 }],
    ['~~~~~~~?', { error: 'invalidDelta', offset: 1 }],
    ['??_mljP?', { error: 'coordinateRange', index: 2 }], // A 91° latitude delta at precision 5.
  ])('reports a malformed polyline %j', (source, error) => {
    expect(decodePolyline(source, 5)).toEqual({ ok: false, ...error })
  })

  it('enforces both limits without truncating valid inputs at either limit', () => {
    const points = Array.from({ length: polylinePointLimit }, () => [0, 0])
    const shape = JSON.stringify(geoJSON(points))
    const padded = shape.padEnd(polylineInputLimit)
    const text = '??'.repeat(polylinePointLimit)
    expect(encodePolyline(padded, 5)).toEqual({ ok: true, value: text, count: polylinePointLimit })
    expect(decodePolyline(text.padEnd(polylineInputLimit), 5)).toEqual({ ok: true, value: geoJSON(points), count: polylinePointLimit })
    expect(encodePolyline(padded + ' ', 5)).toEqual({ ok: false, error: 'inputLimit' })
    expect(decodePolyline(text.padEnd(polylineInputLimit) + ' ', 5)).toEqual({ ok: false, error: 'inputLimit' })
    expect(encodePolyline(JSON.stringify(geoJSON([...points, [0, 0]])), 5)).toEqual({ ok: false, error: 'pointLimit' })
    expect(decodePolyline(text + '??', 5)).toEqual({ ok: false, error: 'pointLimit' })
  })
})
