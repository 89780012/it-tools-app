import { describe, expect, it } from 'vitest'
import { analyzeGpxTrack, gpxStatisticsExample } from '../gpx-track-statistics'
import { gpxPointLimit, gpxTextLimit } from '../gpx-to-geojson'

function reportFor(xml: string) {
  const result = analyzeGpxTrack(xml)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('GPX track statistics', () => {
  it('sums the example without adding distance or elevation across segments', () => {
    const { summary, segments } = reportFor(gpxStatisticsExample)
    expect(summary).toMatchObject({
      tracks: 1, segments: 2, points: 5, pairs: 3, elevationPairs: 3,
      ascentMeters: 45, descentMeters: 5, minElevationMeters: 1035, maxElevationMeters: 1130,
    })
    expect(summary.distanceMeters).toBeCloseTo(972.2503, 3)
    expect(segments.map(({ track, segment, ascentMeters, descentMeters }) =>
      [track, segment, ascentMeters, descentMeters])).toEqual([[1, 1, 25, 5], [1, 2, 20, 0]])
  })

  it('uses the short arc across the antimeridian and handles coincident pole coordinates', () => {
    const { summary, segments } = reportFor(`<gpx><trk>
      <trkseg><trkpt lat="0" lon="179"/><trkpt lat="0" lon="-179"/></trkseg>
      <trkseg><trkpt lat="90" lon="-110"/><trkpt lat="90" lon="81"/></trkseg>
      <trkseg><trkpt lat="0" lon="180"/><trkpt lat="0" lon="-180"/></trkseg>
    </trk></gpx>`)
    expect(summary.distanceMeters).toBeCloseTo(222390.1605, 3)
    expect(segments[1].distanceMeters).toBe(0)
    expect(segments[2].distanceMeters).toBe(0)
  })

  it('retains segment numbering and skips a missing elevation without connecting its neighbors', () => {
    const { summary, segments } = reportFor(`<g:gpx xmlns:g="http://www.topografix.com/GPX/1/0">
      <g:wpt lat="0" lon="0"><g:ele>9999</g:ele></g:wpt>
      <g:rte><g:rtept lat="30" lon="30"><g:ele>9999</g:ele></g:rtept></g:rte>
      <g:trk><g:trkseg/></g:trk>
      <g:trk>
        <g:trkseg/>
        <g:trkseg>
          <g:trkpt lat="0" lon="0"><g:ele>-8</g:ele></g:trkpt>
          <g:trkpt lat="0" lon="1"/>
          <g:trkpt lat="0" lon="2"><g:ele>10</g:ele></g:trkpt>
          <g:trkpt lat="0" lon="3"><g:ele>7.5</g:ele></g:trkpt>
        </g:trkseg>
      </g:trk>
      <g:trk><g:trkseg><g:trkpt lat="30" lon="30"><g:ele>42</g:ele></g:trkpt></g:trkseg></g:trk>
    </g:gpx>`)
    expect(summary).toMatchObject({
      tracks: 2, segments: 2, points: 5, pairs: 3, elevationPairs: 1,
      ascentMeters: 0, descentMeters: 2.5, minElevationMeters: -8, maxElevationMeters: 42,
    })
    expect(summary.distanceMeters).toBeCloseTo(333585.2407, 3)
    expect(segments[0]).toMatchObject({ track: 2, segment: 2, minElevationMeters: -8, maxElevationMeters: 10 })
    expect(segments[1]).toEqual({
      track: 3, segment: 1, points: 1, distanceMeters: 0, pairs: 0, elevationPairs: 0,
      ascentMeters: null, descentMeters: null, minElevationMeters: 42, maxElevationMeters: 42,
    })
  })

  it('distinguishes zero gain from unavailable gain and retains zero elevation', () => {
    const withElevation = '<trkpt lat="0" lon="0"><ele>0</ele></trkpt>'
    const withoutElevation = '<trkpt lat="0" lon="0"/>'
    const xml = (points: string) => `<gpx><trk><trkseg>${points}</trkseg></trk></gpx>`
    expect(reportFor(xml(withElevation.repeat(2))).summary).toMatchObject({
      elevationPairs: 1, ascentMeters: 0, descentMeters: 0, minElevationMeters: 0, maxElevationMeters: 0,
    })
    expect(reportFor(xml(withoutElevation.repeat(2))).summary).toMatchObject({
      elevationPairs: 0, ascentMeters: null, descentMeters: null, minElevationMeters: null, maxElevationMeters: null,
    })
  })

  it.each([
    ['', { error: 'required' }],
    ['<gpx><trk></gpx>', { error: 'xml' }],
    ['<kml/>', { error: 'root' }],
    ['<gpx xmlns="urn:other"/>', { error: 'root' }],
    ['<!DOCTYPE gpx SYSTEM "gpx.dtd"><gpx/>', { error: 'doctype' }],
    ['<gpx><trk><trkseg/></trk></gpx>', { error: 'noTrack' }],
    ['<gpx><wpt lat="0" lon="0"/></gpx>', { error: 'noTrack' }],
    ['<gpx><rte><rtept lat="0" lon="0"/></rte></gpx>', { error: 'noTrack' }],
    ['<gpx><trk><trkseg><trkpt lat="0" lon="181"/></trkseg></trk></gpx>', { error: 'coordinates', index: 1 }],
    ['<gpx><trk><trkseg><trkpt lat="0" lon="0"><ele>NaN</ele></trkpt></trkseg></trk></gpx>', { error: 'elevation', index: 1 }],
  ])('reports a specific input failure for %s', (source, error) => {
    expect(analyzeGpxTrack(source)).toEqual({ ok: false, ...error })
  })

  it('reports elevation changes too large for a finite JSON number', () => {
    const value = '1' + '0'.repeat(308)
    const point = (ele: string) => `<trkpt lat="0" lon="0"><ele>${ele}</ele></trkpt>`
    const source = `<gpx><trk><trkseg>${point('-' + value)}${point(value)}</trkseg></trk></gpx>`
    expect(analyzeGpxTrack(source)).toEqual({ ok: false, error: 'elevationOverflow' })
  })

  it('accepts the text and point limits and rejects an additional point or code unit', () => {
    const point = '<trkpt lat="0" lon="0"/>'
    const document = (count: number) => `<gpx><trk><trkseg>${point.repeat(count)}</trkseg></trk></gpx>`
    const max = document(gpxPointLimit).padEnd(gpxTextLimit)
    expect(reportFor(max).summary.points).toBe(gpxPointLimit)
    expect(analyzeGpxTrack(max + ' ')).toEqual({ ok: false, error: 'textLimit' })
    expect(analyzeGpxTrack(document(gpxPointLimit + 1))).toEqual({ ok: false, error: 'pointLimit' })
  }, 15_000)
})
