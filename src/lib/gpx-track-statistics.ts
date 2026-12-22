import { EARTH_RADIUS_METERS } from './coordinate-distance'
import { convertGpx } from './gpx-to-geojson'

function emptyTotals() {
  return {
    points: 0,
    distanceMeters: 0,
    ascentMeters: 0,
    descentMeters: 0,
    minElevationMeters: null as number | null,
    maxElevationMeters: null as number | null,
    pairs: 0,
    elevationPairs: 0,
  }
}

function withElevationAvailability(totals: ReturnType<typeof emptyTotals>) {
  return {
    ...totals,
    ascentMeters: totals.elevationPairs ? totals.ascentMeters : null,
    descentMeters: totals.elevationPairs ? totals.descentMeters : null,
  }
}

type SegmentStatistics = ReturnType<typeof withElevationAvailability> & { track: number; segment: number }
type ParseFailure = Extract<ReturnType<typeof convertGpx>, { ok: false }>
export type GpxStatisticsResult =
  | { ok: true; report: { summary: ReturnType<typeof withElevationAvailability> & { tracks: number; segments: number }; segments: SegmentStatistics[] } }
  | ParseFailure
  | { ok: false; error: 'noTrack' | 'elevationOverflow' }

function horizontalDistance([fromLon, fromLat]: [number, number], [toLon, toLat]: [number, number]) {
  const radians = Math.PI / 180
  const difference = Math.abs(toLon - fromLon)
  const longitudeArc = Math.min(difference, 360 - difference)
  const fromCosine = Math.abs(fromLat) === 90 ? 0 : Math.cos(fromLat * radians)
  const toCosine = Math.abs(toLat) === 90 ? 0 : Math.cos(toLat * radians)
  const h = Math.sin((toLat - fromLat) * radians / 2) ** 2 +
    fromCosine * toCosine * Math.sin(longitudeArc * radians / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, h)))
}

export function analyzeGpxTrack(source: string): GpxStatisticsResult {
  const data = convertGpx(source)
  if (!data.ok) return data.error === 'empty' ? { ok: false, error: 'noTrack' } : data

  const summary = emptyTotals()
  const segments: SegmentStatistics[] = []
  const tracks = new Set<number>()

  for (const { geometry, properties } of data.features) {
    if (properties.kind !== 'track') continue
    const { track, segment } = properties
    tracks.add(track)
    const positions = geometry.type === 'LineString' ? geometry.coordinates : [geometry.coordinates]
    const elevations = geometry.type === 'LineString' ? properties.elevations : [properties.elevation]
    const totals = emptyTotals()
    totals.points = positions.length
    totals.pairs = positions.length - 1

    for (const [index, point] of positions.entries()) {
      const elevation = elevations?.[index]
      if (elevation != null) {
        summary.minElevationMeters = Math.min(elevation, summary.minElevationMeters ?? elevation)
        summary.maxElevationMeters = Math.max(elevation, summary.maxElevationMeters ?? elevation)
        totals.minElevationMeters = Math.min(elevation, totals.minElevationMeters ?? elevation)
        totals.maxElevationMeters = Math.max(elevation, totals.maxElevationMeters ?? elevation)
      }
      if (index === 0) continue
      totals.distanceMeters += horizontalDistance(positions[index - 1], point)
      const previous = elevations?.[index - 1]
      if (elevation != null && previous != null) {
        totals.elevationPairs++
        const difference = elevation - previous
        totals.ascentMeters += Math.max(difference, 0)
        totals.descentMeters += Math.max(-difference, 0)
      }
    }

    summary.points += totals.points
    summary.pairs += totals.pairs
    summary.elevationPairs += totals.elevationPairs
    summary.distanceMeters += totals.distanceMeters
    summary.ascentMeters += totals.ascentMeters
    summary.descentMeters += totals.descentMeters
    segments.push({ track, segment, ...withElevationAvailability(totals) })
  }

  if (!segments.length) return { ok: false, error: 'noTrack' }
  if (!Number.isFinite(summary.ascentMeters) || !Number.isFinite(summary.descentMeters)) {
    return { ok: false, error: 'elevationOverflow' }
  }
  return {
    ok: true,
    report: {
      summary: { tracks: tracks.size, segments: segments.length, ...withElevationAvailability(summary) },
      segments,
    },
  }
}

export const gpxStatisticsExample = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ToolkitPub" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Morning hike</name>
    <trkseg>
      <trkpt lat="45.831" lon="6.865"><ele>1035</ele></trkpt>
      <trkpt lat="45.833" lon="6.869"><ele>1060</ele></trkpt>
      <trkpt lat="45.834" lon="6.870"><ele>1055</ele></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="45.842" lon="6.880"><ele>1110</ele></trkpt>
      <trkpt lat="45.845" lon="6.884"><ele>1130</ele></trkpt>
    </trkseg>
  </trk>
</gpx>`
