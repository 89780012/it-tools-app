export const wktTextLimit = 100_000
export const wktPositionLimit = 5_000
export const wktGeometryDepthLimit = 16

type Position = [number, number]
type Polygon = Position[][]

type GeoJSONGeometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'MultiPoint' | 'LineString'; coordinates: Position[] }
  | { type: 'MultiLineString' | 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Polygon[] }
  | { type: 'GeometryCollection'; geometries: GeoJSONGeometry[] }

type ParseError = 'syntax' | 'type' | 'srid' | 'dimensions' | 'empty' | 'coordinates'
  | 'shortLine' | 'shortRing' | 'openRing' | 'positionLimit' | 'depthLimit'

type Conversion =
  | { ok: true; geometry: GeoJSONGeometry; positions: number }
  | { ok: false; error: 'required' | 'textLimit' }
  | { ok: false; error: ParseError; line: number; column: number }

class WktError extends Error {
  constructor(readonly code: ParseError, readonly offset: number) {
    super(code)
  }
}

// Anchored to the current offset. The last alternative keeps invalid characters as tokens.
const numberPattern = /[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/
const numberToken = new RegExp(`^${numberPattern.source}$`)

class WktParser {
  private readonly tokenPattern = new RegExp(`\\s*(${numberPattern.source}|[A-Za-z]+|\\S)`, 'y')
  private token = ''
  private offset = 0
  private end = 0
  private positionCount = 0

  constructor(private readonly source: string) {
    this.advance()
  }

  private advance() {
    this.tokenPattern.lastIndex = this.end
    const match = this.tokenPattern.exec(this.source)
    const token = match?.[1] ?? ''
    this.end = token ? this.tokenPattern.lastIndex : this.source.length
    this.offset = this.end - token.length
    this.token = token.toUpperCase()
  }

  private fail(code: ParseError, offset = this.offset): never {
    throw new WktError(code, offset)
  }

  private take(token: string) {
    if (this.token !== token) return false
    this.advance()
    return true
  }

  private expect(token: string) {
    if (!this.take(token)) this.fail('syntax')
  }

  private enclosed<T>(read: () => T): T {
    if (this.token === 'EMPTY') this.fail('empty')
    this.expect('(')
    const item = read()
    this.expect(')')
    return item
  }

  private list<T>(readItem: () => T): T[] {
    return this.enclosed(() => {
      const items = [readItem()]
      while (this.take(',')) items.push(readItem())
      return items
    })
  }

  private ordinate(limit: number) {
    if (!numberToken.test(this.token)) this.fail('coordinates')
    const value = Number(this.token)
    if (!Number.isFinite(value) || Math.abs(value) > limit) this.fail('coordinates')
    this.advance()
    return value
  }

  private position(): Position {
    if (this.token === 'EMPTY') this.fail('empty')
    if (++this.positionCount > wktPositionLimit) this.fail('positionLimit')
    const longitudeEnd = this.end
    const longitude = this.ordinate(180)
    if (this.offset === longitudeEnd) this.fail('syntax')
    const latitude = this.ordinate(90)
    if (numberToken.test(this.token)) this.fail('dimensions')
    return [longitude, latitude]
  }

  private line() {
    const start = this.offset
    const positions = this.list(() => this.position())
    if (positions.length < 2) this.fail('shortLine', start)
    return positions
  }

  private polygon(): Polygon {
    let ringIndex = 0
    return this.list(() => {
      const start = this.offset
      const ring = this.list(() => this.position())
      if (ring.length < 4) this.fail('shortRing', start)
      const [x, y] = ring[0]
      const [lastX, lastY] = ring[ring.length - 1]
      if (x !== lastX || y !== lastY) this.fail('openRing', start)

      // Translate to the first vertex to reduce cancellation for small rings.
      let area = 0
      for (let i = 1; i < ring.length - 2; i++) {
        const [ax, ay] = ring[i]
        const [bx, by] = ring[i + 1]
        area += (ax - x) * (by - y) - (bx - x) * (ay - y)
      }
      const exterior = ringIndex++ === 0
      if (exterior ? area < 0 : area > 0) ring.reverse()
      return ring
    })
  }

  private geometry(depth: number): GeoJSONGeometry {
    if (depth > wktGeometryDepthLimit) this.fail('depthLimit')
    const start = this.offset
    const type = this.token
    if (!type) this.fail('syntax')
    if (/^(?:POINT|LINESTRING|POLYGON|MULTIPOINT|MULTILINESTRING|MULTIPOLYGON|GEOMETRYCOLLECTION)(?:ZM|Z|M)$/.test(type)) {
      this.fail('dimensions', start)
    }
    this.advance()
    if (['Z', 'M', 'ZM'].includes(this.token)) this.fail('dimensions')
    if (this.token === 'EMPTY') this.fail('empty')

    switch (type) {
      case 'POINT': return { type: 'Point', coordinates: this.enclosed(() => this.position()) }
      case 'LINESTRING': return { type: 'LineString', coordinates: this.line() }
      case 'POLYGON': return { type: 'Polygon', coordinates: this.polygon() }
      case 'MULTIPOINT': {
        this.expect('(')
        const read = this.token === '('
          ? () => this.enclosed(() => this.position())
          : () => this.position()
        const coordinates = [read()]
        while (this.take(',')) coordinates.push(read())
        this.expect(')')
        return { type: 'MultiPoint', coordinates }
      }
      case 'MULTILINESTRING': return { type: 'MultiLineString', coordinates: this.list(() => this.line()) }
      case 'MULTIPOLYGON': return { type: 'MultiPolygon', coordinates: this.list(() => this.polygon()) }
      case 'GEOMETRYCOLLECTION': return { type: 'GeometryCollection', geometries: this.list(() => this.geometry(depth + 1)) }
      default: return this.fail('type', start)
    }
  }

  parse() {
    if (this.take('SRID')) {
      this.expect('=')
      if (!this.take('4326')) this.fail('srid')
      this.expect(';')
    }
    const geometry = this.geometry(1)
    this.expect('')
    return { geometry, positions: this.positionCount }
  }
}

export function convertWkt(source: string): Conversion {
  if (source.length > wktTextLimit) return { ok: false, error: 'textLimit' }
  if (!source.trim()) return { ok: false, error: 'required' }

  try {
    return { ok: true, ...new WktParser(source).parse() }
  } catch (error) {
    if (!(error instanceof WktError)) throw error
    const lines = source.slice(0, error.offset).split(/\r\n|[\r\n]/)
    return { ok: false, error: error.code, line: lines.length, column: lines[lines.length - 1].length + 1 }
  }
}

export const wktExample = `SRID=4326;GEOMETRYCOLLECTION (
  POINT (-73.98 40.75),
  LINESTRING (-73.98 40.75, -73.96 40.77),
  POLYGON ((-73.99 40.74, -73.97 40.74, -73.97 40.76, -73.99 40.74))
)`
