export const GEOHASH_ALPHABET = '0123456789bcdefghjkmnpqrstuvwxyz';
export const GEOHASH_INPUT_LIMIT = 100;
export type GeohashErrorCode = 'latitude' | 'longitude' | 'precision' | 'hash' | 'inputLimit';
export type GeohashField = 'latitude' | 'longitude' | 'precision' | 'hash';
export class GeohashError extends Error {
  constructor(public code: GeohashErrorCode, public field: GeohashField) {
    super(code); this.name = 'GeohashError';
  }
}

function boundedInput(input: string, field: GeohashField) {
  if (input.length > GEOHASH_INPUT_LIMIT) throw new GeohashError('inputLimit', field);
  return input.trim();
}

function coordinate(input: string, field: 'latitude' | 'longitude', limit: number) {
  const text = boundedInput(input, field);
  const value = Number(text);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !Number.isFinite(value) || Math.abs(value) > limit) {
    throw new GeohashError(field, field);
  }
  // Reject out-of-range decimals even when Number rounds them onto the boundary.
  const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
  if (Number(whole) === limit && /[1-9]/.test(fraction)) throw new GeohashError(field, field);
  return value;
}

/** Longitude bits precede latitude bits; ties select the upper interval. */
export function encodeGeohash(latitude: string, longitude: string, precision: string) {
  const lat = coordinate(latitude, 'latitude', 90);
  const lon = coordinate(longitude, 'longitude', 180);
  const count = boundedInput(precision, 'precision');
  if (!/^(?:[1-9]|1[0-2])$/.test(count)) throw new GeohashError('precision', 'precision');
  const low = [-180, -90], high = [180, 90], point = [lon, lat];
  let hash = '', digit = 0;
  for (let bit = 0; bit < Number(count) * 5; bit++) {
    const axis = bit % 2;
    const mid = (low[axis] + high[axis]) / 2;
    const upper = point[axis] >= mid;
    digit = digit * 2 + Number(upper);
    if (upper) low[axis] = mid; else high[axis] = mid;
    if (bit % 5 === 4) { hash += GEOHASH_ALPHABET[digit]; digit = 0; }
  }
  return decodeGeohash(hash);
}

export function decodeGeohash(input: string) {
  const text = boundedInput(input, 'hash');
  if (!/^[0-9bcdefghjkmnpqrstuvwxyz]{1,12}$/i.test(text)) throw new GeohashError('hash', 'hash');
  const hash = text.toLowerCase();
  const low = [-180, -90], high = [180, 90];
  let bit = 0;
  for (const char of hash) {
    const digit = GEOHASH_ALPHABET.indexOf(char);
    for (let mask = 16; mask; mask >>= 1) {
      const axis = bit++ % 2;
      const mid = (low[axis] + high[axis]) / 2;
      if (digit & mask) low[axis] = mid; else high[axis] = mid;
    }
  }
  const [west, south] = low, [east, north] = high;
  return {
    hash, west, south, east, north,
    latitude: (south + north) / 2, longitude: (west + east) / 2,
    height: north - south, width: east - west,
  };
}
export type GeohashCell = ReturnType<typeof decodeGeohash>;

/** Show small cell coordinates as reusable plain decimals, retaining Number's digits. */
export function geohashDecimal(value: number) {
  const text = String(value);
  if (!text.includes('e-')) return text;
  const [mantissa, exponent] = text.split('e-');
  const sign = mantissa.startsWith('-') ? '-' : '';
  const digits = mantissa.replace(/[-.]/g, '');
  return `${sign}0.${'0'.repeat(Number(exponent) - 1)}${digits}`;
}

/** RFC 7946 positions use longitude, latitude. The exterior ring is counterclockwise. */
export function geohashGeoJSON(cell: GeohashCell) {
  const { hash, west, south, east, north, longitude, latitude } = cell;
  return JSON.stringify({
    type: 'Feature', bbox: [west, south, east, north],
    properties: { geohash: hash, center: [longitude, latitude] },
    geometry: { type: 'Polygon', coordinates: [[
      [west, south], [east, south], [east, north], [west, north], [west, south],
    ]] },
  }, null, 2);
}
