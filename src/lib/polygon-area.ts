import { normalizeDecimalDigits } from './decimal-digits'

export const polygonLimits = { characters: 40_000, vertices: 500, coordinate: 1_000_000, places: 6 } as const
export const polygonExample = '0,0\n6,0\n6,2\n2,2\n2,5\n0,5\n0,0'

const scale = 10 ** polygonLimits.places
const coordinatePattern = /^([+-]?)(\d*)(?:\.(\d{0,6}))?$/

type Vertex = { x: bigint; y: bigint; line: number }
type Edge = { start: Vertex; end: Vertex; minX: bigint; maxX: bigint; minY: bigint; maxY: bigint }
type Point = { x: number; y: number }

export type PolygonReport = {
  vertices: Point[]
  vertexCount: number
  area: string
  perimeter: number
  centroid: Point
  orientation: 'clockwise' | 'counterclockwise'
}

type PolygonError =
  | { error: 'textLimit' | 'vertexLimit' | 'tooFew' | 'collinear' }
  | { error: 'format' | 'range' | 'backtracking'; line: number }
  | { error: 'duplicate' | 'intersection'; line: number; other: number }

type PolygonResult = { ok: true; report: PolygonReport } | ({ ok: false } & PolygonError)

function coordinate(value: string): bigint | 'format' | 'range' {
  const match = coordinatePattern.exec(normalizeDecimalDigits(value.trim()).replaceAll('−', '-'))
  if (!match || (!match[2] && !match[3])) return 'format'

  const [, sign, whole, fraction = ''] = match
  // A scaled coordinate within the accepted range is a safe integer.
  const magnitude = Number(whole + fraction.padEnd(polygonLimits.places, '0'))
  if (magnitude > polygonLimits.coordinate * scale) return 'range'
  return sign === '-' ? -BigInt(magnitude) : BigInt(magnitude)
}

function readVertices(source: string): Vertex[] | PolygonError {
  if (source.length > polygonLimits.characters) return { error: 'textLimit' }

  const vertices: Vertex[] = []
  for (const [index, text] of source.split(/\r\n|\r|\n/).entries()) {
    if (!text.trim()) continue
    const line = index + 1
    if (vertices.length === polygonLimits.vertices + 1) return { error: 'vertexLimit' }
    const parts = text.split(',')
    if (parts.length !== 2) return { error: 'format', line }
    const x = coordinate(parts[0])
    const y = coordinate(parts[1])
    if (typeof x === 'string') return { error: x, line }
    if (typeof y === 'string') return { error: y, line }
    vertices.push({ x, y, line })
  }

  const first = vertices[0]
  const last = vertices.at(-1)
  if (vertices.length > 1 && first.x === last?.x && first.y === last.y) vertices.pop()
  if (vertices.length > polygonLimits.vertices) return { error: 'vertexLimit' }
  if (vertices.length < 3) return { error: 'tooFew' }

  const seen = new Map<string, number>()
  for (const { x, y, line } of vertices) {
    const key = `${x},${y}`
    const other = seen.get(key)
    if (other !== undefined) return { error: 'duplicate', line, other }
    seen.set(key, line)
  }
  return vertices
}

function cross(a: Vertex, b: Vertex, c: Vertex) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function edge(start: Vertex, end: Vertex): Edge {
  const forwardX = start.x <= end.x
  const forwardY = start.y <= end.y
  return {
    start, end,
    minX: forwardX ? start.x : end.x,
    maxX: forwardX ? end.x : start.x,
    minY: forwardY ? start.y : end.y,
    maxY: forwardY ? end.y : start.y,
  }
}

function straddles(a: bigint, b: bigint) {
  return (a <= 0n && b >= 0n) || (a >= 0n && b <= 0n)
}

function intersects(a: Edge, b: Edge) {
  if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) return false
  return straddles(cross(a.start, a.end, b.start), cross(a.start, a.end, b.end)) &&
    straddles(cross(b.start, b.end, a.start), cross(b.start, b.end, a.end))
}

// Adjacent edges share a vertex and may continue in a straight line. Reject
// reversals there, and reject any contact between non-adjacent edges.
function checkBoundary(edges: Edge[]): PolygonError | undefined {
  const count = edges.length
  for (const [index, { start, end }] of edges.entries()) {
    const previous = edges[(index + count - 1) % count].start
    const dot = (previous.x - start.x) * (end.x - start.x) + (previous.y - start.y) * (end.y - start.y)
    if (dot > 0n && cross(previous, start, end) === 0n) return { error: 'backtracking', line: start.line }
  }

  for (const [index, current] of edges.entries()) {
    const end = index === 0 ? count - 1 : count
    for (let otherIndex = index + 2; otherIndex < end; otherIndex++) {
      const other = edges[otherIndex]
      if (intersects(current, other)) return { error: 'intersection', line: current.start.line, other: other.start.line }
    }
  }
}

function exactArea(twiceArea: bigint) {
  // Divide by 2 × scale², keeping the extra decimal place of a half unit.
  const places = polygonLimits.places * 2 + 1
  const digits = (twiceArea * 5n).toString().padStart(places + 1, '0')
  const fraction = digits.slice(-places).replace(/0+$/, '')
  return digits.slice(0, -places) + (fraction ? `.${fraction}` : '')
}

export function calculatePolygonArea(source: string): PolygonResult {
  const vertices = readVertices(source)
  if (!Array.isArray(vertices)) return { ok: false, ...vertices }
  if (vertices.slice(2).every(vertex => cross(vertices[0], vertices[1], vertex) === 0n)) {
    return { ok: false, error: 'collinear' }
  }

  const edges = vertices.map((start, index) => edge(start, vertices[(index + 1) % vertices.length]))
  const boundaryError = checkBoundary(edges)
  if (boundaryError) return { ok: false, ...boundaryError }

  let twiceArea = 0n
  let momentX = 0n
  let momentY = 0n
  let perimeter = 0
  for (const { start, end } of edges) {
    const term = start.x * end.y - start.y * end.x
    twiceArea += term
    momentX += (start.x + end.x) * term
    momentY += (start.y + end.y) * term
    perimeter += Math.hypot(Number(end.x - start.x), Number(end.y - start.y))
  }

  const sign = twiceArea > 0n ? 1n : -1n
  const absoluteTwiceArea = twiceArea * sign
  const centroidDivisor = Number(3n * absoluteTwiceArea * BigInt(scale))
  return {
    ok: true,
    report: {
      vertices: vertices.map(({ x, y }) => ({ x: Number(x) / scale, y: Number(y) / scale })),
      vertexCount: vertices.length,
      area: exactArea(absoluteTwiceArea),
      perimeter: perimeter / scale,
      centroid: { x: Number(momentX * sign) / centroidDivisor, y: Number(momentY * sign) / centroidDivisor },
      orientation: sign > 0n ? 'counterclockwise' : 'clockwise',
    },
  }
}
