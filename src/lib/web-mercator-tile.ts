const degreesPerRadian = 180 / Math.PI

function longitudeAt(column: number, size: number) {
  return (column / size) * 360 - 180
}

function latitudeAt(row: number, size: number) {
  const mercator = Math.PI * (1 - (2 * row) / size)
  return Math.atan(Math.sinh(mercator)) * degreesPerRadian
}

export const tileZoomLimit = 24
export const tileInputLimit = 64
export const tileLatitudeLimit = latitudeAt(0, 1)

export type TileScheme = 'xyz' | 'tms'
export type TileInput = { zoom: string } & (
  | { mode: 'coordinates'; longitude: string; latitude: string }
  | { mode: 'tile'; scheme: TileScheme; x: string; y: string }
)
type TileField = 'zoom' | 'longitude' | 'latitude' | 'x' | 'y'
type TileError = 'required' | 'tooLong' | 'zoomRange' | 'decimal' | 'longitudeRange' | 'latitudeRange' | 'indexRange'

type TileResult = {
  zoom: number
  x: number
  xyzY: number
  tmsY: number
  bounds: { west: number; south: number; east: number; north: number }
}

type Calculation =
  | { ok: true; tile: TileResult }
  | { ok: false; field: TileField; error: TileError; max?: number }

const unsignedInteger = /^\d+$/
const signedDecimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/

function readField(
  raw: string,
  field: TileField,
  pattern: RegExp,
  min: number,
  max: number,
  rangeError: TileError,
  syntaxError = rangeError,
): { ok: true; value: number } | Extract<Calculation, { ok: false }> {
  if (raw.length > tileInputLimit) return { ok: false, field, error: 'tooLong' }
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, field, error: 'required' }
  if (!pattern.test(trimmed)) {
    return { ok: false, field, error: syntaxError, max }
  }
  const value = Number(trimmed)
  if (value < min || value > max) return { ok: false, field, error: rangeError, max }
  return { ok: true, value }
}

function findTileIndex(size: number, beyondBoundary: (index: number) => boolean) {
  // Search the geographic boundaries used for the reported bounds so that a
  // point taken from a shared edge consistently selects the east or south tile.
  let low = 0
  let high = size
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (beyondBoundary(middle)) low = middle
    else high = middle
  }
  return low
}

export function calculateMercatorTile(input: TileInput): Calculation {
  const zoom = readField(input.zoom, 'zoom', unsignedInteger, 0, tileZoomLimit, 'zoomRange')
  if (!zoom.ok) return zoom
  const size = 2 ** zoom.value
  let column: number
  let row: number

  if (input.mode === 'coordinates') {
    const longitude = readField(input.longitude, 'longitude', signedDecimal, -180, 180, 'longitudeRange', 'decimal')
    if (!longitude.ok) return longitude
    const latitude = readField(input.latitude, 'latitude', signedDecimal, -tileLatitudeLimit, tileLatitudeLimit, 'latitudeRange', 'decimal')
    if (!latitude.ok) return latitude
    column = findTileIndex(size, index => longitude.value >= longitudeAt(index, size))
    row = findTileIndex(size, index => latitude.value <= latitudeAt(index, size))
  } else {
    const x = readField(input.x, 'x', unsignedInteger, 0, size - 1, 'indexRange')
    if (!x.ok) return x
    const y = readField(input.y, 'y', unsignedInteger, 0, size - 1, 'indexRange')
    if (!y.ok) return y
    column = x.value
    row = input.scheme === 'tms' ? size - 1 - y.value : y.value
  }

  return {
    ok: true,
    tile: {
      zoom: zoom.value,
      x: column,
      xyzY: row,
      tmsY: size - 1 - row,
      bounds: {
        west: longitudeAt(column, size),
        south: latitudeAt(row + 1, size),
        east: longitudeAt(column + 1, size),
        north: latitudeAt(row, size),
      },
    },
  }
}
