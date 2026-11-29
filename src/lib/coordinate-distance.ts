export const EARTH_RADIUS_METERS = 6371008.8;
export const COORDINATE_FIELDS = ['latitudeA', 'longitudeA', 'latitudeB', 'longitudeB'] as const;
export type CoordinateField = typeof COORDINATE_FIELDS[number];
export type CoordinateInputs = Record<CoordinateField, string>;
export class CoordinateDistanceError extends Error {
  constructor(public code: 'latitude' | 'longitude' | 'inputLimit', public field: CoordinateField) {
    super(code); this.name = 'CoordinateDistanceError';
  }
}

function parseCoordinate(input: string, field: CoordinateField) {
  if (input.length > 100) throw new CoordinateDistanceError('inputLimit', field);
  const text = input.trim(), limit = field.startsWith('latitude') ? 90 : 180;
  const code = limit === 90 ? 'latitude' : 'longitude';
  const value = Number(text);
  const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !Number.isFinite(value) || Math.abs(value) > limit ||
      (Number(whole) === limit && /[1-9]/.test(fraction))) throw new CoordinateDistanceError(code, field);
  return value === 0 ? 0 : value;
}
const radians = (degrees: number) => degrees * Math.PI / 180;
const degrees = (radians: number) => radians * 180 / Math.PI;
const wrap = (longitude: number) => ((longitude + 180) % 360 + 360) % 360 - 180;

/** Shortest great-circle arc on a sphere using the IUGG mean Earth radius. */
export function coordinateDistance(inputs: CoordinateInputs) {
  const [latitudeA, longitudeA, latitudeB, longitudeB] = COORDINATE_FIELDS.map(field => parseCoordinate(inputs[field], field));
  const a = radians(latitudeA), b = radians(latitudeB), delta = radians(wrap(longitudeB - longitudeA));
  // Exact pole cosines avoid artificial distances between longitude aliases at a pole.
  const ca = Math.abs(latitudeA) === 90 ? 0 : Math.cos(a), cb = Math.abs(latitudeB) === 90 ? 0 : Math.cos(b);
  const sa = Math.sin(a), sb = Math.sin(b);
  const x = ca * sb - sa * cb * Math.cos(delta), y = cb * Math.sin(delta);
  const angle = Math.atan2(Math.hypot(x, y), sa * sb + ca * cb * Math.cos(delta));
  const coincident = angle < 1e-12, antipodal = Math.PI - angle < 1e-12;
  const bearing = (xx: number, yy: number) => (degrees(Math.atan2(yy, xx)) + 360) % 360;
  const stableBearing = !coincident && !antipodal && ca !== 0 && cb !== 0;
  let midpoint: { latitude: number; longitude: number } | null = null;
  if (!antipodal) {
    const mx = ca + cb * Math.cos(delta), my = cb * Math.sin(delta), mz = sa + sb;
    midpoint = {
      latitude: degrees(Math.atan2(mz, Math.hypot(mx, my))),
      longitude: Math.hypot(mx, my) < 1e-12 ? 0 : wrap(longitudeA + degrees(Math.atan2(my, mx))),
    };
  }
  return {
    latitudeA, longitudeA, latitudeB, longitudeB,
    meters: angle * EARTH_RADIUS_METERS, angle: degrees(angle), midpoint,
    bearingAB: stableBearing ? bearing(x, y) : null,
    bearingBA: stableBearing ? bearing(cb * sa - sb * ca * Math.cos(delta), -ca * Math.sin(delta)) : null,
  };
}
export type CoordinateDistanceResult = ReturnType<typeof coordinateDistance>;

/** Fixed precision without negative zero, for readable summaries and clipboard output. */
export function distanceNumber(value: number, places = 6) {
  const text = value.toFixed(places);
  return Number(text) === 0 ? (0).toFixed(places) : text;
}
