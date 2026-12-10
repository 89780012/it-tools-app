export const gpxTextLimit = 1_000_000
export const gpxFileLimit = 1024 * 1024
export const gpxPointLimit = 20_000

const gpxNamespaces = new Set(['http://www.topografix.com/GPX/1/0', 'http://www.topografix.com/GPX/1/1'])
const decimal = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/
// Consume unterminated sections to the end too, so malformed XML is scanned once.
const xmlDeclarations = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<!DOCTYPE\b/g

type Position = [longitude: number, latitude: number]
type Point = { position: Position; elevation: number | null; time: string | null }
type Properties = {
  kind: 'waypoint' | 'route' | 'track'
  name?: string
  description?: string
  route?: number
  track?: number
  segment?: number
  elevation?: number
  elevations?: (number | null)[]
  time?: string
  times?: (string | null)[]
}
type Feature = {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: Position } | { type: 'LineString'; coordinates: Position[] }
  properties: Properties
}
type InputError = 'required' | 'textLimit' | 'doctype' | 'xml' | 'root' | 'empty' | 'pointLimit'
type PointFailure = { ok: false; error: 'coordinates' | 'elevation'; index: number }
type Conversion = { ok: true; features: Feature[]; points: number } | { ok: false; error: InputError } | PointFailure

const failure = (error: InputError) => ({ ok: false as const, error })

function gpxElements(element: Element) {
  const children: Element[] = []
  for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
    if (child.namespaceURI === element.namespaceURI) children.push(child)
  }
  return children
}

function readDecimal(value: string | null | undefined) {
  const text = value?.trim()
  if (!text || !decimal.test(text)) return NaN
  const number = Number(text)
  return Number.isFinite(number) ? number : NaN
}

function makeFeature(points: Point[], properties: Properties): Feature {
  if (points.length === 1) {
    const { position, elevation, time } = points[0]
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: position },
      properties: { ...properties, ...(elevation !== null && { elevation }), ...(time !== null && { time }) },
    }
  }
  const elevations = points.map(point => point.elevation)
  const times = points.map(point => point.time)
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: points.map(point => point.position) },
    properties: { ...properties, ...(elevations.some(value => value !== null) && { elevations }), ...(times.some(value => value !== null) && { times }) },
  }
}

export function convertGpx(source: string): Conversion {
  if (source.length > gpxTextLimit) return failure('textLimit')
  if (!source.trim()) return failure('required')
  for (const [declaration] of source.matchAll(xmlDeclarations)) {
    if (declaration.startsWith('<!DOCTYPE')) return failure('doctype')
  }
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  const root = doc.documentElement
  if (!root || root.localName === 'parsererror' ||
      doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length ||
      doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'parsererror').length) return failure('xml')
  if (doc.doctype) return failure('doctype')
  if (root.localName !== 'gpx' || (root.namespaceURI !== null && !gpxNamespaces.has(root.namespaceURI))) return failure('root')

  const features: Feature[] = []
  let pointCount = 0
  let route = 0
  let track = 0

  function append(elements: Element[], properties: Properties): PointFailure | { ok: false; error: 'pointLimit' } | undefined {
    const points: Point[] = []
    for (const element of elements) {
      if (++pointCount > gpxPointLimit) return { ok: false, error: 'pointLimit' }
      const lat = readDecimal(element.getAttribute('lat'))
      const lon = readDecimal(element.getAttribute('lon'))
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return { ok: false, error: 'coordinates', index: pointCount }
      const children = gpxElements(element)
      const elevationNode = children.find(child => child.localName === 'ele')
      const elevation = elevationNode ? readDecimal(elevationNode.textContent) : null
      if (elevation !== null && !Number.isFinite(elevation)) return { ok: false, error: 'elevation', index: pointCount }
      const time = children.find(child => child.localName === 'time')?.textContent?.trim() || null
      points.push({ position: [lon, lat], elevation, time })
    }
    if (points.length) features.push(makeFeature(points, properties))
  }

  for (const element of gpxElements(root)) {
    const kind = element.localName
    if (kind !== 'wpt' && kind !== 'rte' && kind !== 'trk') continue
    const children = gpxElements(element)
    const name = children.find(child => child.localName === 'name')?.textContent?.trim()
    const description = children.find(child => child.localName === 'desc')?.textContent?.trim()
    const metadata = { ...(name && { name }), ...(description && { description }) }

    if (kind === 'trk') {
      track++
      let segment = 0
      for (const node of children.filter(child => child.localName === 'trkseg')) {
        const points = gpxElements(node).filter(child => child.localName === 'trkpt')
        const error = append(points, { kind: 'track', ...metadata, track, segment: ++segment })
        if (error) return error
      }
    } else {
      const error = kind === 'wpt'
        ? append([element], { kind: 'waypoint', ...metadata })
        : append(children.filter(child => child.localName === 'rtept'), { kind: 'route', ...metadata, route: ++route })
      if (error) return error
    }
  }
  return features.length ? { ok: true, features, points: pointCount } : failure('empty')
}

export const gpxExample = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ToolkitPub" xmlns="http://www.topografix.com/GPX/1/1">
  <wpt lat="45.831" lon="6.865">
    <name>Trailhead</name>
    <ele>1035</ele>
  </wpt>
  <rte>
    <name>Planned route</name>
    <rtept lat="45.831" lon="6.865"/>
    <rtept lat="45.836" lon="6.873"/>
  </rte>
  <trk>
    <name>Morning hike</name>
    <trkseg>
      <trkpt lat="45.831" lon="6.865">
        <ele>1035</ele>
        <time>2026-06-15T08:00:00Z</time>
      </trkpt>
      <trkpt lat="45.833" lon="6.869"/>
    </trkseg>
    <trkseg>
      <trkpt lat="45.835" lon="6.871"/>
    </trkseg>
  </trk>
</gpx>`
