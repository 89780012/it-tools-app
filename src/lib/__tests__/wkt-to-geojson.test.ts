import { describe, expect, it } from 'vitest'
import { convertWkt, wktExample, wktGeometryDepthLimit, wktPositionLimit, wktTextLimit } from '../wkt-to-geojson'

describe('convertWkt', () => {
  it.each([
    ['sRiD = 4326 ; pOiNt ( +18E1\t-90. )', 'Point', [180, -90], 1],
    ['LINESTRING(-180 .25, 179.5 +90)', 'LineString', [[-180, 0.25], [179.5, 90]], 2],
    ['MULTIPOINT (1 2, 3 4)', 'MultiPoint', [[1, 2], [3, 4]], 2],
    ['MULTIPOINT ((1 2), (3 4))', 'MultiPoint', [[1, 2], [3, 4]], 2],
    ['MULTILINESTRING ((0 0, 1 1), (2 2, 3 3))', 'MultiLineString', [[[0, 0], [1, 1]], [[2, 2], [3, 3]]], 4],
    ['MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)), ((2 2, 3 2, 3 3, 2 2)))', 'MultiPolygon', [
      [[[0, 0], [1, 0], [1, 1], [0, 0]]], [[[2, 2], [3, 2], [3, 3], [2, 2]]],
    ], 8],
  ])('converts %s with longitude first', (input, type, coordinates, positions) => {
    expect(convertWkt(input)).toEqual({ ok: true, geometry: { type, coordinates }, positions })
  })

  it('retains nested collection structure and the types of its members', () => {
    expect(convertWkt('GEOMETRYCOLLECTION (POINT (1 2), GEOMETRYCOLLECTION (LINESTRING (3 4, 5 6)))')).toEqual({
      ok: true, positions: 3, geometry: { type: 'GeometryCollection', geometries: [
        { type: 'Point', coordinates: [1, 2] },
        { type: 'GeometryCollection', geometries: [{ type: 'LineString', coordinates: [[3, 4], [5, 6]] }] },
      ] },
    })
    expect(convertWkt(wktExample)).toMatchObject({ ok: true, positions: 7, geometry: { type: 'GeometryCollection' } })
  })

  it('orients exterior and interior polygon rings and preserves closure', () => {
    const input = 'POLYGON ((0 0, 0 6, 6 6, 6 0, 0 0), (1 1, 2 1, 2 2, 1 2, 1 1))'
    expect(convertWkt(input)).toEqual({ ok: true, positions: 10, geometry: { type: 'Polygon', coordinates: [
      [[0, 0], [6, 0], [6, 6], [0, 6], [0, 0]], [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]],
    ] } })
  })

  it.each([
    ['', 'required'],
    ['CIRCULARSTRING (1 1, 2 2, 3 1)', 'type'],
    ['SRID=3857;POINT(1 2)', 'srid'],
    ['SRID=4326 POINT(1 2)', 'syntax'],
    ['POINT Z (1 2 3)', 'dimensions'],
    ['POINTZM (1 2 3 4)', 'dimensions'],
    ['POINT (1 2 3)', 'dimensions'],
    ['POINT EMPTY', 'empty'],
    ['GEOMETRYCOLLECTION (MULTILINESTRING (EMPTY))', 'empty'],
    ['MULTIPOINT (1 2, EMPTY)', 'empty'],
    ['POINT (180.1 0)', 'coordinates'],
    ['POINT (0 -90.1)', 'coordinates'],
    ['POINT (1 1e999)', 'coordinates'],
    ['POINT (NaN 2)', 'coordinates'],
    ['POINT (1-2)', 'syntax'],
    ['POINT (1.2.3)', 'syntax'],
    ['POINT (1 2) POINT (3 4)', 'syntax'],
    ['LINESTRING (0 0)', 'shortLine'],
    ['POLYGON ((0 0, 1 2, 0 0))', 'shortRing'],
    ['POLYGON ((0 0, 0 1, 1 1, 1 0))', 'openRing'],
    ['MULTIPOINT ((1 2), (3 4),)', 'syntax'],
    ['GEOMETRYCOLLECTION (POINT(1 2)', 'syntax'],
  ])('rejects %s with %s', (input, error) => {
    expect(convertWkt(input)).toMatchObject({ ok: false, error })
  })

  it('reports the position of invalid coordinates and unexpected trailing input', () => {
    expect(convertWkt('LINESTRING (0 0,\r\n  1 91)')).toEqual({ ok: false, error: 'coordinates', line: 2, column: 5 })
    expect(convertWkt('POINT(1 2) !')).toEqual({ ok: false, error: 'syntax', line: 1, column: 12 })
  })

  it('accepts each resource limit exactly and rejects the next unit', () => {
    const text = 'POINT (1 2)'.padStart(wktTextLimit)
    expect(convertWkt(text)).toMatchObject({ ok: true })
    expect(convertWkt(`${text} `)).toEqual({ ok: false, error: 'textLimit' })

    function multipoint(count: number) {
      return `MULTIPOINT (${Array(count).fill('1 2').join(',')})`
    }
    expect(convertWkt(multipoint(wktPositionLimit))).toMatchObject({ ok: true, positions: wktPositionLimit })
    expect(convertWkt(multipoint(wktPositionLimit + 1))).toMatchObject({ ok: false, error: 'positionLimit' })

    function nested(depth: number) {
      return `${'GEOMETRYCOLLECTION('.repeat(depth - 1)}POINT(1 2)${')'.repeat(depth - 1)}`
    }
    expect(convertWkt(nested(wktGeometryDepthLimit))).toMatchObject({ ok: true, positions: 1 })
    expect(convertWkt(nested(wktGeometryDepthLimit + 1))).toMatchObject({ ok: false, error: 'depthLimit' })
  })
})
