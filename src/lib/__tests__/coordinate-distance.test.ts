import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { coordinateDistance, CoordinateDistanceError, EARTH_RADIUS_METERS, distanceNumber, COORDINATE_FIELDS } from '../coordinate-distance';
const calculate = (a: number | string, b: number | string, c: number | string, d: number | string) => coordinateDistance({ latitudeA: String(a), longitudeA: String(b), latitudeB: String(c), longitudeB: String(d) });

describe('spherical coordinate distance', () => {
  it('matches London–New York reference distance and initial bearings', () => {
    const r = calculate(51.5074, -0.1278, 40.7128, -74.006);
    expect(r.meters / 1000).toBeCloseTo(5570.230, 3);
    expect(r.bearingAB).toBeCloseTo(288.330, 3);
    expect(r.bearingBA).toBeCloseTo(51.213, 3);
    expect(r.midpoint?.latitude).toBeCloseTo(52.36844, 5);
    expect(r.midpoint?.longitude).toBeCloseTo(-41.29031, 5);
  });
  it('matches an independent quarter circumference, cardinal bearings and midpoint', () => {
    const r = calculate(0, 0, 0, 90);
    expect(r.meters).toBeCloseTo(Math.PI * EARTH_RADIUS_METERS / 2, 7);
    expect(r.angle).toBe(90); expect(r.bearingAB).toBe(90); expect(r.bearingBA).toBe(270);
    expect(r.midpoint).toEqual({ latitude: 0, longitude: 45 });
    expect(calculate(0, 0, 45, 0).bearingAB).toBe(0);
    expect(calculate(45, 0, 0, 0).bearingAB).toBe(180);
  });
  it('uses the short arc across the date line', () => {
    const r = calculate(0, 179, 0, -179);
    expect(r.angle).toBeCloseTo(2, 10); expect(r.bearingAB).toBe(90);
    expect(r.midpoint?.longitude).toBe(-180);
    expect(r.meters).toBeCloseTo(EARTH_RADIUS_METERS * Math.PI / 90, 6);
  });
  it.each([[12, 180, 12, -180], [90, -140, 90, 80], [-90, 0, -90, 170], [51, -2, 51, -2]])(
    'recognizes coincident positions and longitude aliases: %s %s %s %s', (a, b, c, d) => {
      const r = calculate(a, b, c, d);
      expect(r.meters).toBe(0); expect(r.bearingAB).toBeNull(); expect(r.bearingBA).toBeNull();
      expect(r.midpoint?.latitude).toBeCloseTo(a, 10);
    });
  it.each([[0, 0, 0, 180], [30, 20, -30, -160], [90, -180, -90, 180]])(
    'handles antipodes without inventing a unique midpoint: %s %s %s %s', (a, b, c, d) => {
      const r = calculate(a, b, c, d);
      expect(r.meters).toBeCloseTo(Math.PI * EARTH_RADIUS_METERS, 6);
      expect(r.bearingAB).toBeNull(); expect(r.bearingBA).toBeNull(); expect(r.midpoint).toBeNull();
    });
  it('returns valid polar distances and midpoints while omitting polar bearings', () => {
    const r = calculate(90, 0, 0, 50);
    expect(r.angle).toBe(90); expect(r.bearingAB).toBeNull(); expect(r.bearingBA).toBeNull();
    expect(r.midpoint?.latitude).toBeCloseTo(45, 10); expect(r.midpoint?.longitude).toBeCloseTo(50, 10);
    expect(calculate(45, 0, 45, 180).midpoint).toEqual({ latitude: 90, longitude: 0 });
  });
  it('retains small separations near coincidence and antipodes', () => {
    const tiny = calculate(0, 0, '0.00000001', 0);
    expect(tiny.meters).toBeCloseTo(0.0011119508, 10);
    expect(tiny.bearingAB).toBe(0);
    const nearAnti = calculate(0, 0, '0.00000001', 180);
    expect(Math.PI * EARTH_RADIUS_METERS - nearAnti.meters).toBeCloseTo(tiny.meters, 7);
    expect(nearAnti.midpoint).not.toBeNull(); expect(nearAnti.bearingAB).not.toBeNull();
  });
  it('accepts signed plain decimals and surrounding whitespace', () => {
    expect(calculate(' +.5 ', ' -0. ', '00.5', ' +0 ')).toMatchObject({ meters: 0, latitudeA: .5, longitudeA: 0 });
    expect(calculate('0'.padEnd(100), 0, 0, 0).meters).toBe(0);
  });
  it.each(['', ' ', 'NaN', 'Infinity', '1e1', '0x10', '51,5', '45°', '１', '−5', '5 0', '1\n2'])('rejects malformed coordinates %j', input => {
    for (const field of COORDINATE_FIELDS) {
      const inputs = { latitudeA: '0', longitudeA: '0', latitudeB: '0', longitudeB: '0', [field]: input };
      expect(() => coordinateDistance(inputs)).toThrow(CoordinateDistanceError);
      try { coordinateDistance(inputs); } catch (e) { expect(e).toMatchObject({ field, code: field.startsWith('latitude') ? 'latitude' : 'longitude' }); }
    }
  });
  it.each(['90.000000000000000001', '-90.000000000000000001', '91', '-91'])('rejects latitude outside exact decimal bounds %s', value => {
    expect(() => calculate(value, 0, 0, 0)).toThrow('latitude');
    expect(() => calculate(0, 0, value, 0)).toThrow('latitude');
  });
  it.each(['180.000000000000000001', '-180.000000000000000001', '181', '-181'])('rejects longitude outside exact decimal bounds %s', value => {
    expect(() => calculate(0, value, 0, 0)).toThrow('longitude');
    expect(() => calculate(0, 0, 0, value)).toThrow('longitude');
  });
  it('enforces the per-field limit before trimming', () => {
    for (const field of COORDINATE_FIELDS) {
      const inputs = { latitudeA: '0', longitudeA: '0', latitudeB: '0', longitudeB: '0', [field]: '0'.padEnd(101) };
      expect(() => coordinateDistance(inputs)).toThrow('inputLimit');
    }
  });
  it('has symmetric bounded distances, reversed bearings and an equidistant midpoint', () => {
    fc.assert(fc.property(fc.tuple(...Array.from({ length: 4 }, (_, i) => fc.integer({ min: i % 2 ? -1800000 : -899999, max: i % 2 ? 1800000 : 899999 }))), values => {
      const [a,b,c,d] = values.map(v => v / 10000), forward = calculate(a,b,c,d), reverse = calculate(c,d,a,b);
      expect(forward.meters).toBeGreaterThanOrEqual(0); expect(forward.meters).toBeLessThanOrEqual(Math.PI * EARTH_RADIUS_METERS);
      expect(forward.meters).toBeCloseTo(reverse.meters, 5);
      if (forward.bearingAB !== null) expect(forward.bearingAB).toBeCloseTo(reverse.bearingBA!, 7);
      if (forward.midpoint) {
        const m = forward.midpoint;
        expect(calculate(a,b,m.latitude.toFixed(12),m.longitude.toFixed(12)).meters).toBeCloseTo(forward.meters / 2, 4);
        expect(calculate(c,d,m.latitude.toFixed(12),m.longitude.toFixed(12)).meters).toBeCloseTo(forward.meters / 2, 4);
      }
    }), { numRuns: 400, seed: 108 });
  });
  it('formats precision and eliminates negative zero', () => {
    expect(distanceNumber(-0.000000001)).toBe('0.000000');
    expect(distanceNumber(5570.230418, 3)).toBe('5570.230');
  });
});
