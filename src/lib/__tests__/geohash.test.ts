import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { encodeGeohash as encode, decodeGeohash as decode, geohashGeoJSON, geohashDecimal, GeohashError, GEOHASH_ALPHABET } from '../geohash';

describe('Geohash spatial cells', () => {
  it('matches published reference coordinates and exact ezs42 bounds', () => {
    expect(encode('42.6', '-5.6', '5').hash).toBe('ezs42');
    expect(encode('57.64911', '10.40744', '11').hash).toBe('u4pruydqqvj');
    expect(decode('ezs42')).toEqual({ hash: 'ezs42', west: -5.625, south: 42.5830078125,
      east: -5.5810546875, north: 42.626953125, latitude: 42.60498046875,
      longitude: -5.60302734375, width: 0.0439453125, height: 0.0439453125 });
  });
  it.each([
    ['0', [-180, -90, -135, -45]], ['s', [0, 0, 45, 45]],
    ['u', [0, 45, 45, 90]], ['z', [135, 45, 180, 90]],
  ])('decodes independently known coarse cell %s', (hash, bounds) => {
    const cell = decode(hash as string);
    expect([cell.west, cell.south, cell.east, cell.north]).toEqual(bounds);
  });
  it.each([
    ['0', '0', 's00000000000'], ['90', '180', 'zzzzzzzzzzzz'],
    ['-90', '-180', '000000000000'], ['90', '-180', 'bpbpbpbpbpbp'],
    ['-90', '180', 'pbpbpbpbpbpb'], ['-0', '-0', 's00000000000'],
  ])('handles world boundaries and midpoint ties at %s, %s', (lat, lon, hash) => {
    expect(encode(lat, lon, '12').hash).toBe(hash);
  });
  it('accepts surrounding whitespace, uppercase hashes and plain signed decimals', () => {
    expect(decode(' \tEZS42\n')).toEqual(decode('ezs42'));
    expect(encode(' +042.600 ', ' -005.600 ', ' 5 ')).toEqual(decode('ezs42'));
    expect(encode('.5', '-.5', '1').hash).toBe('e');
    expect(encode('0.', '0', '1').hash).toBe('s');
    expect(decode('s'.padEnd(100))).toEqual(decode('s'));
  });
  it('contains the source point, preserves prefixes, and re-encodes centers for all precisions', () => {
    fc.assert(fc.property(
      fc.double({ min: -90, max: 90, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      fc.integer({ min: 1, max: 12 }), (lat, lon, precision) => {
        // The UI accepts plain decimals, so expand very small scientific notation.
        const a = lat.toFixed(15), b = lon.toFixed(15);
        const cell = encode(a, b, String(precision));
        expect(cell.hash).toHaveLength(precision);
        expect(Number(a)).toBeGreaterThanOrEqual(cell.south); expect(Number(a)).toBeLessThanOrEqual(cell.north);
        expect(Number(b)).toBeGreaterThanOrEqual(cell.west); expect(Number(b)).toBeLessThanOrEqual(cell.east);
        expect(cell.width).toBe(360 / 2 ** Math.ceil(precision * 5 / 2));
        expect(cell.height).toBe(180 / 2 ** Math.floor(precision * 5 / 2));
        expect(encode(geohashDecimal(cell.latitude), geohashDecimal(cell.longitude), String(precision))).toEqual(cell);
        expect(encode(a, b, '12').hash.startsWith(cell.hash)).toBe(true);
      }), { numRuns: 500, seed: 107 });
  });
  it('covers all 32 first-level cells without overlap in their centers', () => {
    const centers = new Set();
    for (const hash of GEOHASH_ALPHABET) {
      const cell = decode(hash);
      centers.add([cell.latitude, cell.longitude].join(','));
      expect(encode(String(cell.latitude), String(cell.longitude), '1').hash).toBe(hash);
      expect(cell.width * cell.height).toBe(360 * 180 / 32);
    }
    expect(centers.size).toBe(32);
  });
  it.each([0, -0, 180, -90, 0.00000008381903171539307, -0.00000008381903171539307])('formats %s without scientific notation or loss of Number precision', value => {
    const text = geohashDecimal(value);
    expect(text).not.toContain('e'); expect(Number(text)).toBe(value === 0 ? 0 : value);
  });
  it('exports RFC 7946 coordinate order, closed ring, counterclockwise winding and exact bounds', () => {
    const feature = JSON.parse(geohashGeoJSON(decode('ezs42')));
    expect(feature.type).toBe('Feature'); expect(feature.geometry.type).toBe('Polygon');
    expect(feature.bbox).toEqual([-5.625, 42.5830078125, -5.5810546875, 42.626953125]);
    expect(feature.properties).toEqual({ geohash: 'ezs42', center: [-5.60302734375, 42.60498046875] });
    const ring: number[][] = feature.geometry.coordinates[0];
    expect(ring).toEqual([[-5.625, 42.5830078125], [-5.5810546875, 42.5830078125],
      [-5.5810546875, 42.626953125], [-5.625, 42.626953125], [-5.625, 42.5830078125]]);
    expect(ring.slice(0, -1).reduce((sum, [x, y], i) => sum + x * ring[i + 1][1] - ring[i + 1][0] * y, 0)).toBeGreaterThan(0);
  });
  const badCoordinates = ['', ' ', 'NaN', 'Infinity', '0x10', '1e1', '1,5', '1 2', '１２', '90°', '--1'];
  it.each(badCoordinates)('rejects invalid coordinate %j with the correct field', value => {
    for (const field of ['latitude', 'longitude'] as const) {
      expect(() => encode(field === 'latitude' ? value : '0', field === 'longitude' ? value : '0', '5'))
        .toThrow(expect.objectContaining({ code: field, field }));
    }
  });
  it.each(['90.0001', '-90.0001', '90.00000000000000001', '-90.00000000000000001', '91'])('rejects out-of-range latitude %s', value => {
    expect(() => encode(value, '0', '5')).toThrow(expect.objectContaining({ code: 'latitude' }));
  });
  it.each(['180.0001', '-180.0001', '180.00000000000000001', '-180.00000000000000001', '181'])('rejects out-of-range longitude %s', value => {
    expect(() => encode('0', value, '5')).toThrow(expect.objectContaining({ code: 'longitude' }));
  });
  it.each(['', '0', '13', '-1', '1.5', '01', '+5', '1e1', '５'])('rejects invalid precision %j', value => {
    expect(() => encode('0', '0', value)).toThrow(expect.objectContaining({ code: 'precision', field: 'precision' }));
  });
  it.each(['', ' ', 'a', 'i', 'l', 'o', 'ez s42', 'ezs42!', 'ézs42', 'K', 's'.repeat(13)])('rejects invalid hash %j', value => {
    expect(() => decode(value)).toThrow(expect.objectContaining({ code: 'hash', field: 'hash' }));
  });
  it('enforces the raw input limit for every field before trimming', () => {
    for (const field of ['latitude', 'longitude', 'precision', 'hash'] as const) {
      const value = '0'.padEnd(101);
      const call = () => field === 'hash' ? decode(value) : encode(field === 'latitude' ? value : '0', field === 'longitude' ? value : '0', field === 'precision' ? value : '5');
      expect(call).toThrow(GeohashError); expect(call).toThrow(expect.objectContaining({ code: 'inputLimit', field }));
    }
    expect(encode('0'.padEnd(100), '0'.padEnd(100), '5'.padEnd(100)).hash).toBe('s0000');
  });
});
