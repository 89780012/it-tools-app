import { describe, expect, it } from 'vitest'
import { convertCoordinates, type CoordinateFormat } from '../coordinate-format-converter'

describe('convertCoordinates', () => {
  it.each<[CoordinateFormat, string, string, string]>([
    ['decimal', '-33.8568', '151.2153', '33° 51′ 24.480″ S, 151° 12′ 55.080″ E'],
    ['dms', '33° 51′ 24.480″ S', '151° 12′ 55.080″ E', '-33.85680000, 151.21530000'],
    ['dms', '51°30\'26.4"n', '-0 7 39.6', '51.50733333, -0.12766667'],
    ['dms', '+2 10 0', '4 2 30,5 w', '2.16666667, -4.04180556'],
    ['decimal', ' −٣٣٫٨٥٦٨ ', '१५१,２１５３', '33° 51′ 24.480″ S, 151° 12′ 55.080″ E'],
    ['decimal', '+.5', '-,5', '0° 30′ 00.000″ N, 0° 30′ 00.000″ W'],
    ['decimal', '90', '-180', '90° 00′ 00.000″ N, 180° 00′ 00.000″ W'],
    ['dms', '90 0 0 s', '180 0 0 E', '-90.00000000, 180.00000000'],
    ['decimal', '-0', '+0', '0° 00′ 00.000″ S, 0° 00′ 00.000″ E'],
    ['dms', '0 0 0 S', '0 0 0 W', '-0.00000000, -0.00000000'],
    ['decimal', '89.999999999999', '179.999999999999', '90° 00′ 00.000″ N, 180° 00′ 00.000″ E'],
    ['decimal', '12.01666665', '-0.00000125', '12° 01′ 00.000″ N, 0° 00′ 00.005″ W'],
    ['dms', '-0 0 .000018', '179 59 59.999999999999', '-0.00000001, 180.00000000'],
    ['dms', '0 0 0.000017999999 S', '0 0 0.000018 E', '-0.00000000, 0.00000001'],
  ])('converts %s from %s, %s to %s', (format, latitude, longitude, value) => {
    expect(convertCoordinates(format, latitude, longitude)).toEqual({ ok: true, value })
  })

  it.each<[CoordinateFormat, string, string, string, string]>([
    ['decimal', ' ', '', 'latitude', 'required'],
    ['decimal', '0', '  ', 'longitude', 'required'],
    ['decimal', '0'.repeat(65), '0', 'latitude', 'tooLong'],
    ['decimal', '4e1', '0', 'latitude', 'format'],
    ['decimal', '0', '0.0000000000001', 'longitude', 'format'],
    ['decimal', '90.000000000001', '0', 'latitude', 'range'],
    ['decimal', '0', '-180.000000000001', 'longitude', 'range'],
    ['dms', '12:20:40', '0 0 0', 'latitude', 'format'],
    ['dms', '12 2.5 0', '0 0 0', 'latitude', 'format'],
    ['dms', '12 0 -2', '0 0 0', 'latitude', 'format'],
    ['dms', '12 60 0', '0 0 0', 'latitude', 'parts'],
    ['dms', '12 0 60', '0 0 0', 'latitude', 'parts'],
    ['dms', '12 0 0 E', '0 0 0', 'latitude', 'hemisphere'],
    ['dms', '0 0 0', '12 0 0 N', 'longitude', 'hemisphere'],
    ['dms', '-12 0 0 S', '0 0 0', 'latitude', 'sign'],
    ['dms', '90 0 .000000000001', '0 0 0', 'latitude', 'range'],
    ['dms', '0 0 0', '180 0 .000000000001 W', 'longitude', 'range'],
  ])('rejects %s inputs %s and %s', (format, latitude, longitude, field, error) => {
    expect(convertCoordinates(format, latitude, longitude)).toEqual({ ok: false, field, error })
  })
})
