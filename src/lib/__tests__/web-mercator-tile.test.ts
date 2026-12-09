import { describe, expect, it } from 'vitest'
import { calculateMercatorTile, tileInputLimit, tileLatitudeLimit, tileZoomLimit, type TileInput } from '../web-mercator-tile'

const point = { mode: 'coordinates', zoom: '5', longitude: '139.6917', latitude: '35.6895' } as const
const tile = { mode: 'tile', scheme: 'xyz', zoom: '5', x: '28', y: '12' } as const

function result(input: TileInput) {
  const calculation = calculateMercatorTile(input)
  if (!calculation.ok) throw new Error(JSON.stringify(calculation))
  return calculation.tile
}

describe('Web Mercator tile calculator', () => {
  it('finds the Tokyo tile and its EPSG:3857 geographic bounds in either scheme', () => {
    const expected = result(point)
    expect(expected).toMatchObject({ zoom: 5, x: 28, xyzY: 12, tmsY: 19 })
    expect(expected.bounds.west).toBe(135)
    expect(expected.bounds.east).toBe(146.25)
    expect(expected.bounds.south).toBeCloseTo(31.9521622380, 10)
    expect(expected.bounds.north).toBeCloseTo(40.9798980696, 10)
    expect(result(tile)).toEqual(expected)
    expect(result({ ...tile, scheme: 'tms', y: '19' })).toEqual(expected)
  })

  it('returns the entire Mercator grid at zoom zero and includes the world edges at maximum zoom', () => {
    expect(result({ ...tile, zoom: '0', x: '0', y: '0' })).toEqual({
      zoom: 0, x: 0, xyzY: 0, tmsY: 0,
      bounds: { west: -180, east: 180, north: tileLatitudeLimit, south: -tileLatitudeLimit },
    })
    const last = 2 ** tileZoomLimit - 1
    const corner = { ...point, zoom: String(tileZoomLimit) }
    const northWest = result({ ...corner, longitude: '-180', latitude: String(tileLatitudeLimit) })
    expect(northWest).toMatchObject({ x: 0, xyzY: 0, tmsY: last, bounds: { west: -180, north: tileLatitudeLimit } })
    const southEast = result({ ...corner, longitude: '180', latitude: String(-tileLatitudeLimit) })
    expect(southEast).toMatchObject({ x: last, xyzY: last, tmsY: 0, bounds: { east: 180, south: -tileLatitudeLimit } })
    expect(result({ ...tile, scheme: 'tms', zoom: corner.zoom, x: String(last), y: '0' })).toEqual(southEast)
  })

  it('uses the east and south tiles on shared edges, including edges returned by the inverse calculation', () => {
    const edge = result({ ...point, zoom: '1', longitude: '-0', latitude: '+0.0' })
    expect(edge).toMatchObject({ x: 1, xyzY: 1, tmsY: 0, bounds: { west: 0, north: 0 } })
    const { bounds } = result(tile)
    const innerEdge = { ...point, longitude: String(bounds.east), latitude: String(bounds.south) }
    expect(result(innerEdge)).toMatchObject({ x: 29, xyzY: 13, tmsY: 18 })
    expect(result({ ...innerEdge, longitude: '146.249999999', latitude: '31.952162239' }))
      .toMatchObject({ x: 28, xyzY: 12, tmsY: 19 })
  })

  it.each([
    [-122.4194, 37.7749, 17], [18.4241, -33.9249, 24],
    [179.921, -16.1234, 14], [-21.9426, 64.1466, 9],
  ])('matches the forward projection for (%s, %s) at zoom %s', (longitude, latitude, zoom) => {
    const size = 2 ** zoom
    const projection = Math.asinh(Math.tan(latitude * Math.PI / 180))
    const x = Math.floor((longitude + 180) / 360 * size)
    const y = Math.floor((1 - projection / Math.PI) / 2 * size)
    const calculated = result({ ...point, longitude: String(longitude), latitude: String(latitude), zoom: String(zoom) })
    expect(calculated).toMatchObject({ x, xyzY: y, tmsY: size - 1 - y })
    expect(longitude).toBeGreaterThan(calculated.bounds.west)
    expect(longitude).toBeLessThan(calculated.bounds.east)
    expect(latitude).toBeGreaterThan(calculated.bounds.south)
    expect(latitude).toBeLessThan(calculated.bounds.north)
  })

  it('accepts whitespace, leading zeros and decimal fractions without a leading digit', () => {
    expect(result({ ...point, zoom: ' 02 ', longitude: ' -.5 ', latitude: ' +.5 ' }))
      .toMatchObject({ zoom: 2, x: 1, xyzY: 1 })
    expect(result({ ...tile, x: ' 028 ', y: '0012' })).toEqual(result(tile))
  })

  it.each([
    [{ ...point, zoom: '' }, 'zoom', 'required'],
    [{ ...point, zoom: '25' }, 'zoom', 'zoomRange'],
    [{ ...point, zoom: '2.5' }, 'zoom', 'zoomRange'],
    [{ ...point, longitude: '181' }, 'longitude', 'longitudeRange'],
    [{ ...point, longitude: '139,6917' }, 'longitude', 'decimal'],
    [{ ...point, longitude: '1e2' }, 'longitude', 'decimal'],
    [{ ...point, longitude: 'NaN' }, 'longitude', 'decimal'],
    [{ ...point, latitude: '   ' }, 'latitude', 'required'],
    [{ ...point, latitude: '-85.051128779807' }, 'latitude', 'latitudeRange'],
    [{ ...point, latitude: '90' }, 'latitude', 'latitudeRange'],
    [{ ...point, longitude: '0'.repeat(tileInputLimit + 1) }, 'longitude', 'tooLong'],
    [{ ...tile, x: '-1' }, 'x', 'indexRange'],
    [{ ...tile, x: '32' }, 'x', 'indexRange'],
    [{ ...tile, y: '12.5' }, 'y', 'indexRange'],
    [{ ...tile, scheme: 'tms', y: '32' } as const, 'y', 'indexRange'],
  ] as const)('reports the relevant field and error for %j', (input, field, error) => {
    expect(calculateMercatorTile(input)).toMatchObject({ ok: false, field, error })
  })

  it('reports the largest tile index at the selected zoom', () => {
    expect(calculateMercatorTile({ ...tile, zoom: '0', x: '1' }))
      .toEqual({ ok: false, field: 'x', error: 'indexRange', max: 0 })
    expect(calculateMercatorTile({ ...tile, zoom: '24', y: '16777216' }))
      .toEqual({ ok: false, field: 'y', error: 'indexRange', max: 16777215 })
  })
})
