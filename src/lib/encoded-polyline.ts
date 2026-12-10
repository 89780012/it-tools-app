export const polylineInputLimit = 200_000
export const polylinePointLimit = 5_000

export type PolylinePrecision = 5 | 6
type Position = [longitude: number, latitude: number]
type LineString = { type: 'LineString'; coordinates: Position[] }
type Failure = { ok: false } & (
  | { error: 'required' | 'inputLimit' | 'invalidJson' | 'lineString' | 'pointMinimum' | 'pointLimit' }
  | { error: 'position' | 'coordinateRange'; index: number }
  | { error: 'character' | 'incomplete' | 'invalidDelta'; offset: number }
)
type Result<T> = { ok: true; value: T; count: number } | Failure

function scaledCoordinate(value: number, precision: PolylinePrecision): number {
  // Shift the decimal exponent before rounding so decimal halves round symmetrically.
  const [coefficient, exponent = '0'] = Math.abs(value).toString().split('e')
  const scaled = Number(`${coefficient}e${Number(exponent) + precision}`)
  return Math.sign(value) * Math.round(scaled)
}

function encodeDelta(delta: number): string {
  let unsigned = delta < 0 ? -2 * delta - 1 : 2 * delta
  let encoded = ''
  while (unsigned >= 32) {
    encoded += String.fromCharCode(63 + 32 + unsigned % 32)
    unsigned = Math.floor(unsigned / 32)
  }
  return encoded + String.fromCharCode(63 + unsigned)
}

export function encodePolyline(source: string, precision: PolylinePrecision): Result<string> {
  if (source.length > polylineInputLimit) return { ok: false, error: 'inputLimit' }
  if (!source.trim()) return { ok: false, error: 'required' }

  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    return { ok: false, error: 'invalidJson' }
  }
  if (!parsed || typeof parsed !== 'object' || !('type' in parsed) || parsed.type !== 'LineString'
    || !('coordinates' in parsed) || !Array.isArray(parsed.coordinates)) {
    return { ok: false, error: 'lineString' }
  }
  if (parsed.coordinates.length < 2) return { ok: false, error: 'pointMinimum' }
  if (parsed.coordinates.length > polylinePointLimit) return { ok: false, error: 'pointLimit' }

  const parts: string[] = []
  let previousLat = 0
  let previousLon = 0
  for (const [index, position] of parsed.coordinates.entries()) {
    if (!Array.isArray(position) || position.length !== 2
      || !position.every(value => typeof value === 'number' && Number.isFinite(value))) {
      return { ok: false, error: 'position', index: index + 1 }
    }
    const [longitude, latitude] = position
    if (Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
      return { ok: false, error: 'coordinateRange', index: index + 1 }
    }
    const lat = scaledCoordinate(latitude, precision)
    const lon = scaledCoordinate(longitude, precision)
    // GeoJSON lists longitude first, while Polyline stores latitude first.
    parts.push(encodeDelta(lat - previousLat) + encodeDelta(lon - previousLon))
    previousLat = lat
    previousLon = lon
  }
  return { ok: true, value: parts.join(''), count: parts.length }
}

export function decodePolyline(source: string, precision: PolylinePrecision): Result<LineString> {
  if (source.length > polylineInputLimit) return { ok: false, error: 'inputLimit' }
  const start = source.length - source.trimStart().length
  const end = source.trimEnd().length
  if (start >= end) return { ok: false, error: 'required' }

  const factor = 10 ** precision
  const maxLat = 90 * factor
  const maxLon = 180 * factor
  // A hop across the full longitude range needs at most twice maxLon before zigzag encoding.
  const maxUnsigned = 4 * maxLon
  let cursor = start

  function readDelta(): { ok: true; value: number } | Failure {
    const offset = cursor + 1
    let unsigned = 0
    let place = 1
    while (cursor < end) {
      const chunk = source.charCodeAt(cursor++) - 63
      if (chunk < 0 || chunk > 63) return { ok: false, error: 'character', offset: cursor }
      const payload = chunk % 32
      unsigned += payload * place
      if (unsigned > maxUnsigned) return { ok: false, error: 'invalidDelta', offset }
      if (chunk < 32) {
        if (place > 1 && payload === 0) return { ok: false, error: 'invalidDelta', offset }
        const magnitude = Math.floor(unsigned / 2)
        return { ok: true, value: unsigned % 2 === 0 ? magnitude : -magnitude - 1 }
      }
      place *= 32
      if (place > maxUnsigned) return { ok: false, error: 'invalidDelta', offset }
    }
    return { ok: false, error: 'incomplete', offset }
  }

  const coordinates: Position[] = []
  let latitude = 0
  let longitude = 0
  while (cursor < end) {
    if (coordinates.length >= polylinePointLimit) return { ok: false, error: 'pointLimit' }
    const latDelta = readDelta()
    if (!latDelta.ok) return latDelta
    const lonDelta = readDelta()
    if (!lonDelta.ok) return lonDelta
    latitude += latDelta.value
    longitude += lonDelta.value
    if (Math.abs(latitude) > maxLat || Math.abs(longitude) > maxLon) {
      return { ok: false, error: 'coordinateRange', index: coordinates.length + 1 }
    }
    coordinates.push([longitude / factor, latitude / factor])
  }
  if (coordinates.length < 2) return { ok: false, error: 'pointMinimum' }
  return { ok: true, value: { type: 'LineString', coordinates }, count: coordinates.length }
}
