import { describe, expect, it } from 'vitest'
import { calculateGeoJSONBounds, geoJSONCollectionDepthLimit, geoJSONInputLimit } from '../geojson-bbox'

const point = (coordinates: unknown) => ({ type: 'Point', coordinates })
const collection = (...geometries: unknown[]) => ({ type: 'GeometryCollection', geometries })
const feature = (geometry: unknown) => ({ type: 'Feature', geometry, properties: null })
const multiPoint = (coordinates: unknown[]) => ({ type: 'MultiPoint', coordinates })
const calculate = (data: unknown, shortest = false) => calculateGeoJSONBounds(JSON.stringify(data), shortest)

describe('GeoJSON bounding box', () => {
  it('takes longitude before latitude and accepts altitude and a UTF-8 BOM', () => {
    expect(calculateGeoJSONBounds('\uFEFF {"type":"Point","coordinates":[120.5,-42.25,100]}')).toEqual({
      ok: true, bbox: [120.5, -42.25, 120.5, -42.25], positionCount: 1,
    })
    expect(calculateGeoJSONBounds('{"type":"Point","coordinates":[-0,0]}')).toEqual({
      ok: true, bbox: [0, 0, 0, 0], positionCount: 1,
    })
  })

  it('finds all vertices through features and nested geometry collections', () => {
    const outerRing = [[-30, -12], [4, -12], [4, 15], [-30, 15], [-30, -12]]
    const hole = [[-4, -3], [0, 1], [-4, 2], [-4, -3]]
    const triangle = [[18, 0, 10], [20, 0, 20], [20, 12, 10], [18, 0, 10]]
    const data = {
      type: 'FeatureCollection',
      bbox: [0, 0, 0, 0],
      features: [
        feature(null),
        { ...feature({ type: 'LineString', coordinates: [[1, -90], [180, 30]] }), properties: { coordinates: [-180, 90] } },
        feature(collection(
          { type: 'MultiLineString', coordinates: [[[-20, -15], [-15, -16]], [[3, 4], [2, 31]]] },
          collection(
            { type: 'MultiPolygon', coordinates: [[triangle]] },
            { type: 'Polygon', coordinates: [outerRing, hole] },
            { type: 'MultiPoint', coordinates: [] },
          ),
        )),
      ],
    }
    expect(calculate(data)).toEqual({ ok: true, bbox: [-30, -90, 180, 31], positionCount: 19 })
  })

  it('can choose the smaller complementary span across the antimeridian', () => {
    const data = multiPoint([[177.5, -18.1], [-179.4, -16.3], [179.8, -17.2], [-179.4, -18]])
    expect(calculate(data)).toEqual({ ok: true, bbox: [-179.4, -18.1, 179.8, -16.3], positionCount: 4 })
    expect(calculate(data, true)).toEqual({ ok: true, bbox: [177.5, -18.1, -179.4, -16.3], positionCount: 4 })
  })

  it('keeps an ordinary interval when it is shortest or tied', () => {
    expect(calculate(multiPoint([[1, 20], [5, 23], [2, 21]]), true)).toEqual({
      ok: true, bbox: [1, 20, 5, 23], positionCount: 3,
    })
    expect(calculate(multiPoint([[90, -1], [-90, 7]]), true)).toEqual({
      ok: true, bbox: [-90, -1, 90, 7], positionCount: 2,
    })
  })

  it('treats ±180° as the same meridian in shortest mode and preserves the ordinary endpoints', () => {
    const same = multiPoint([[-180, -90], [180, 90]])
    expect(calculate(same)).toEqual({ ok: true, bbox: [-180, -90, 180, 90], positionCount: 2 })
    expect(calculate(same, true)).toEqual({ ok: true, bbox: [-180, -90, -180, 90], positionCount: 2 })
    expect(calculate(multiPoint([[178, 1], [-180, 2]]), true)).toEqual({
      ok: true, bbox: [178, 1, 180, 2], positionCount: 2,
    })
    expect(calculate(multiPoint([[-178, 1], [180, 2]]), true)).toEqual({
      ok: true, bbox: [-180, 1, -178, 2], positionCount: 2,
    })
  })

  it('enforces the input limit in UTF-16 units', () => {
    const data = JSON.stringify({ ...feature(point([1, 2])), properties: { note: '🗺️' } })
    const atLimit = data.padEnd(geoJSONInputLimit)
    expect(calculateGeoJSONBounds(atLimit)).toEqual({ ok: true, bbox: [1, 2, 1, 2], positionCount: 1 })
    expect(calculateGeoJSONBounds(atLimit + ' ')).toEqual({ ok: false, error: 'tooLong' })
  })

  it('bounds collection nesting at the documented depth', () => {
    let data: unknown = point([1, 2])
    for (let index = 0; index < geoJSONCollectionDepthLimit; index++) data = collection(data)
    expect(calculate(data)).toEqual({ ok: true, bbox: [1, 2, 1, 2], positionCount: 1 })
    expect(calculate(collection(data))).toEqual({
      ok: false, error: 'depth', path: '$' + '.geometries[0]'.repeat(geoJSONCollectionDepthLimit),
    })
  })

  it.each([
    [' \n', 'empty', undefined],
    ['{', 'json', undefined],
    ['[]', 'object', '$'],
    ['{"type":"Topology"}', 'type', '$.type'],
    ['{"type":"Feature"}', 'object', '$.geometry'],
    ['{"type":"FeatureCollection","features":null}', 'array', '$.features'],
    ['{"type":"Point","coordinates":null}', 'array', '$.coordinates'],
    ['{"type":"Point","coordinates":[1]}', 'position', '$.coordinates'],
    ['{"type":"Point","coordinates":[1,2,3,4]}', 'position', '$.coordinates'],
    ['{"type":"Point","coordinates":[1,2,"3"]}', 'position', '$.coordinates'],
    ['{"type":"Point","coordinates":[1,2,1e309]}', 'position', '$.coordinates'],
    ['{"type":"Point","coordinates":[180.01,0]}', 'longitude', '$.coordinates[0]'],
    ['{"type":"Point","coordinates":[0,-91]}', 'latitude', '$.coordinates[1]'],
    ['{"type":"LineString","coordinates":[[1,2]]}', 'line', '$.coordinates'],
    ['{"type":"Polygon","coordinates":[[[0,0],[1,0],[0,0]]]}', 'ringLength', '$.coordinates[0]'],
    ['{"type":"Polygon","coordinates":[[[0,0,1],[1,0],[1,1],[0,0,2]]]}', 'ringClosed', '$.coordinates[0]'],
    ['{"type":"Feature","geometry":null}', 'noPositions', undefined],
    ['{"type":"Point","coordinates":[]}', 'noPositions', undefined],
    ['{"type":"GeometryCollection","geometries":[{"type":"Feature","geometry":null}]}', 'type', '$.geometries[0].type'],
  ])('rejects %s with a targeted error', (input, error, path) => {
    expect(calculateGeoJSONBounds(input)).toEqual({ ok: false, error, ...(path ? { path } : {}) })
  })

  it('returns the invalid vertex path inside a collection instead of partial bounds', () => {
    expect(calculate({
      type: 'FeatureCollection',
      features: [feature(point([0, 0])), feature(collection(multiPoint([[10, 20], [20, 91]])))],
    })).toEqual({
      ok: false, error: 'latitude', path: '$.features[1].geometry.geometries[0].coordinates[1][1]',
    })
  })
})
