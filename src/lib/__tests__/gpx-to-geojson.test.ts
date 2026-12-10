import { describe, expect, it } from 'vitest'
import { convertGpx, gpxExample, gpxPointLimit, gpxTextLimit } from '../gpx-to-geojson'

describe('GPX to GeoJSON', () => {
  it('converts waypoints, a route and separate track segments in document order', () => {
    expect(convertGpx(gpxExample)).toEqual({
      ok: true,
      points: 6,
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [6.865, 45.831] },
          properties: { kind: 'waypoint', name: 'Trailhead', elevation: 1035 },
        },
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [[6.865, 45.831], [6.873, 45.836]] },
          properties: { kind: 'route', name: 'Planned route', route: 1 },
        },
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [[6.865, 45.831], [6.869, 45.833]] },
          properties: { kind: 'track', name: 'Morning hike', track: 1, segment: 1, elevations: [1035, null], times: ['2026-06-15T08:00:00Z', null] },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [6.871, 45.835] },
          properties: { kind: 'track', name: 'Morning hike', track: 1, segment: 2 },
        },
      ],
    })
  })

  it('handles prefixed GPX 1.0, XML escaping and geographic bounds while ignoring foreign elements', () => {
    const xml = `<g:gpx xmlns:g="http://www.topografix.com/GPX/1/0" xmlns:x="urn:other">
      <!-- <!DOCTYPE gpx> -->
      <x:wpt lat="bad" lon="bad"/>
      <g:rte/>
      <g:rte><g:name>Top &amp; bottom</g:name><g:desc><![CDATA[<!DOCTYPE manual>]]></g:desc>
        <g:rtept lat="+90" lon="-180"><x:ele>invalid</x:ele><g:ele>0</g:ele><g:time>2002-01-02T03:04:05+01:00</g:time></g:rtept>
      </g:rte>
      <g:trk><g:trkseg/><g:trkseg><g:trkpt lat="-90" lon="180"/><g:trkpt lat=".5" lon="-0.5"/></g:trkseg></g:trk>
    </g:gpx>`
    expect(convertGpx(xml)).toEqual({
      ok: true,
      points: 3,
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-180, 90] },
          properties: { kind: 'route', name: 'Top & bottom', description: '<!DOCTYPE manual>', route: 2, elevation: 0, time: '2002-01-02T03:04:05+01:00' },
        },
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [[180, -90], [-0.5, 0.5]] },
          properties: { kind: 'track', track: 1, segment: 2 },
        },
      ],
    })
  })

  it.each([
    ['', { error: 'required' }],
    ['<gpx><x></gpx>', { error: 'xml' }],
    ['<gpx><!-- <wpt lat="0" lon="0"/></gpx>', { error: 'xml' }],
    ['<kml/>', { error: 'root' }],
    ['<gpx xmlns="urn:other"/>', { error: 'root' }],
    ['<gpx><trk><trkseg/></trk><rte/></gpx>', { error: 'empty' }],
    ['<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY label "example">]><gpx/>', { error: 'doctype' }],
    ['<gpx><wpt lat="91" lon="0"/></gpx>', { error: 'coordinates', index: 1 }],
    ['<gpx><wpt lat="0"/><wpt lat="0" lon="0"/></gpx>', { error: 'coordinates', index: 1 }],
    ['<gpx><wpt lat="0" lon="0"/><rte><rtept lat="1e1" lon="0"/></rte></gpx>', { error: 'coordinates', index: 2 }],
    ['<gpx><wpt lat="0" lon="180.01"/></gpx>', { error: 'coordinates', index: 1 }],
    ['<gpx><wpt lat="0" lon="0"><ele>NaN</ele></wpt></gpx>', { error: 'elevation', index: 1 }],
  ])('returns a specific error for %s', (source, error) => {
    expect(convertGpx(source)).toEqual({ ok: false, ...error })
  })

  it('accepts the exact text limit and rejects one extra code unit', () => {
    const input = '<gpx><wpt lat="0" lon="0"/></gpx>'.padEnd(gpxTextLimit)
    expect(convertGpx(input)).toMatchObject({ ok: true, points: 1 })
    expect(convertGpx(input + ' ')).toEqual({ ok: false, error: 'textLimit' })
  })

  it('accepts the exact point limit and rejects an overflowing track instead of truncating it', () => {
    const point = '<trkpt lat="0" lon="0"/>'
    const input = (count: number) => `<gpx><trk><trkseg>${point.repeat(count)}</trkseg></trk></gpx>`
    const result = convertGpx(input(gpxPointLimit))
    expect(result).toMatchObject({ ok: true, points: gpxPointLimit })
    if (result.ok) expect(result.features[0].geometry.coordinates).toHaveLength(gpxPointLimit)
    expect(convertGpx(input(gpxPointLimit + 1))).toEqual({ ok: false, error: 'pointLimit' })
  }, 15_000)
})
