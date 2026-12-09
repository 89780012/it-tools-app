export const geoJSONInputLimit = 200_000
export const geoJSONCollectionDepthLimit = 32

type Bounds = [west: number, south: number, east: number, north: number]
type Position = [longitude: number, latitude: number, altitude?: number]
type ErrorCode = 'empty' | 'tooLong' | 'json' | 'object' | 'type' | 'array' |
  'position' | 'longitude' | 'latitude' | 'line' | 'ringLength' | 'ringClosed' | 'depth' | 'noPositions'
type Result =
  | { ok: true; bbox: Bounds; positionCount: number }
  | { ok: false; error: ErrorCode; path?: string }

class GeoJSONError extends Error {
  constructor(readonly code: ErrorCode, readonly path: string) {
    super(code)
  }
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new GeoJSONError('array', path)
  return value
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new GeoJSONError('object', path)
  }
  return value as Record<string, unknown>
}

const geometryTypes = ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection']

function shortestLongitudeBounds(longitudes: number[], west: number, east: number) {
  longitudes.sort((a, b) => a - b)
  // The complement of the largest gap contains every vertex. Prefer the
  // ordinary interval on a tie, and treat both representations of 180° alike.
  let largestGap = 360 - (east - west)
  let bounds = [west, east]
  for (let index = 1; index < longitudes.length; index++) {
    const before = longitudes[index - 1]
    const after = longitudes[index]
    const gap = after - before
    if (gap > largestGap) {
      largestGap = gap
      bounds = [after, before]
    }
  }
  const [start, end] = bounds
  return [start, end === -180 && start > -180 ? 180 : end] as const
}

export function calculateGeoJSONBounds(source: string, shortestLongitude = false): Result {
  if (source.length > geoJSONInputLimit) return { ok: false, error: 'tooLong' }
  if (!source.trim()) return { ok: false, error: 'empty' }

  let root: unknown
  try {
    root = JSON.parse(source.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'json' }
  }

  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  let positionCount = 0
  const longitudes: number[] = []

  function visitPosition(value: unknown, path: string): Position {
    if (!Array.isArray(value) || (value.length !== 2 && value.length !== 3) || !value.every(Number.isFinite)) {
      throw new GeoJSONError('position', path)
    }
    const position = value as Position
    const [longitude, latitude] = position
    if (longitude < -180 || longitude > 180) throw new GeoJSONError('longitude', path + '[0]')
    if (latitude < -90 || latitude > 90) throw new GeoJSONError('latitude', path + '[1]')
    const x = shortestLongitude && longitude === 180 ? -180 : longitude
    west = Math.min(west, x)
    east = Math.max(east, x)
    south = Math.min(south, latitude)
    north = Math.max(north, latitude)
    if (shortestLongitude) longitudes.push(x)
    positionCount++
    return position
  }

  function visitLine(value: unknown, path: string, ring = false) {
    const positions = array(value, path)
    if (positions.length < (ring ? 4 : 2)) {
      throw new GeoJSONError(ring ? 'ringLength' : 'line', path)
    }
    const first = visitPosition(positions[0], path + '[0]')
    const lastIndex = positions.length - 1
    for (let index = 1; index < lastIndex; index++) {
      visitPosition(positions[index], `${path}[${index}]`)
    }
    const last = visitPosition(positions[lastIndex], `${path}[${lastIndex}]`)
    if (ring && (first.length !== last.length || first.some((axis, index) => axis !== last[index]))) {
      throw new GeoJSONError('ringClosed', path)
    }
  }

  function visitPolygon(value: unknown, path: string) {
    const rings = array(value, path)
    if (!rings.length) throw new GeoJSONError('ringLength', path)
    rings.forEach((ring, index) => visitLine(ring, `${path}[${index}]`, true))
  }

  function visitGeometry(value: unknown, path: string, collectionDepth = 0) {
    const geometry = object(value, path)
    const { type } = geometry
    if (typeof type !== 'string' || !geometryTypes.includes(type)) {
      throw new GeoJSONError('type', path + '.type')
    }
    if (type === 'GeometryCollection') {
      const membersPath = path + '.geometries'
      if (collectionDepth >= geoJSONCollectionDepthLimit) throw new GeoJSONError('depth', path)
      array(geometry.geometries, membersPath).forEach((member, index) => {
        visitGeometry(member, `${membersPath}[${index}]`, collectionDepth + 1)
      })
      return
    }

    const coordsPath = path + '.coordinates'
    const coordinates = array(geometry.coordinates, coordsPath)
    if (!coordinates.length) return
    switch (type) {
      case 'Point':
        visitPosition(coordinates, coordsPath)
        break
      case 'MultiPoint':
        coordinates.forEach((position, index) => visitPosition(position, `${coordsPath}[${index}]`))
        break
      case 'LineString':
        visitLine(coordinates, coordsPath)
        break
      case 'MultiLineString':
        coordinates.forEach((line, index) => visitLine(line, `${coordsPath}[${index}]`))
        break
      case 'Polygon':
        visitPolygon(coordinates, coordsPath)
        break
      case 'MultiPolygon':
        coordinates.forEach((polygon, index) => visitPolygon(polygon, `${coordsPath}[${index}]`))
        break
    }
  }

  function visitFeature(value: unknown, path: string) {
    const feature = object(value, path)
    if (feature.type !== 'Feature') throw new GeoJSONError('type', path + '.type')
    if (feature.geometry !== null) visitGeometry(feature.geometry, path + '.geometry')
  }

  try {
    const geoJSON = object(root, '$')
    if (geoJSON.type === 'FeatureCollection') {
      array(geoJSON.features, '$.features').forEach((feature, index) => visitFeature(feature, `$.features[${index}]`))
    } else if (geoJSON.type === 'Feature') {
      visitFeature(geoJSON, '$')
    } else {
      visitGeometry(geoJSON, '$')
    }
  } catch (error) {
    if (!(error instanceof GeoJSONError)) throw error
    return { ok: false, error: error.code, path: error.path }
  }

  if (!positionCount) return { ok: false, error: 'noPositions' }
  if (shortestLongitude) [west, east] = shortestLongitudeBounds(longitudes, west, east)
  const bbox: Bounds = [west || 0, south || 0, east || 0, north || 0]
  return { ok: true, bbox, positionCount }
}
