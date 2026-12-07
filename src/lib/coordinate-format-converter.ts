export type CoordinateFormat = 'decimal' | 'dms'
type Axis = 'latitude' | 'longitude'
type CoordinateError = 'required' | 'tooLong' | 'format' | 'hemisphere' | 'sign' | 'parts' | 'range'
type ParsedAngle = { units: bigint; negative: boolean }
type CoordinateResult =
  | { ok: true; value: string }
  | { ok: false; field: Axis; error: CoordinateError }

const scale = 10n ** 12n
const secondsPerDegree = 3600n
const unsignedDecimal = String.raw`(?:\d+|\d*[.,٫]\d{1,12})`
const decimalPattern = new RegExp(`^([+-]?)(${unsignedDecimal})$`)
const dmsPattern = new RegExp(
  String.raw`^([+-]?)(?:(\d+)\s*°\s*(\d+)\s*['′]\s*(${unsignedDecimal})\s*["″]|(\d+)\s+(\d+)\s+(${unsignedDecimal}))\s*([NSEW]?)$`,
  'i',
)

export const coordinateExample: Record<CoordinateFormat, [string, string]> = {
  decimal: ['-33.8568', '151.2153'],
  dms: ['33° 51′ 24.480″ S', '151° 12′ 55.080″ E'],
}

function normalize(input: string) {
  return input.trim().replaceAll('−', '-').replace(/[٠-٩۰-۹०-९０-９]/g, digit => {
    const code = digit.charCodeAt(0)
    if (code >= 0xff10) return String(code - 0xff10)
    if (code >= 0x0966) return String(code - 0x0966)
    if (code >= 0x06f0) return String(code - 0x06f0)
    return String(code - 0x0660)
  })
}

function scaled(value: string) {
  const [whole, fraction = ''] = value.split(/[.,٫]/)
  return BigInt(whole || '0') * scale + BigInt(fraction.padEnd(12, '0'))
}

// Keep input and angular arithmetic exact so boundary validation and rounding agree.
function parseAngle(input: string, format: CoordinateFormat, axis: Axis): ParsedAngle | CoordinateError {
  if (input.length > 64) return 'tooLong'
  const value = normalize(input)
  if (!value) return 'required'
  const limit = axis === 'latitude' ? 90n : 180n
  if (format === 'decimal') {
    const match = decimalPattern.exec(value)
    if (!match) return 'format'
    const [, sign, magnitude] = match
    const units = scaled(magnitude)
    if (units > limit * scale) return 'range'
    return { units: units * secondsPerDegree, negative: sign === '-' }
  }

  const match = dmsPattern.exec(value)
  if (!match) return 'format'
  const [, sign, symbolDegrees, symbolMinutes, symbolSeconds, spacedDegrees, spacedMinutes, spacedSeconds, suffix] = match
  const hemisphere = suffix.toUpperCase()
  if (hemisphere && !(axis === 'latitude' ? 'NS' : 'EW').includes(hemisphere)) return 'hemisphere'
  if (sign && hemisphere) return 'sign'
  const degrees = BigInt(symbolDegrees ?? spacedDegrees)
  const minutes = BigInt(symbolMinutes ?? spacedMinutes)
  const seconds = scaled(symbolSeconds ?? spacedSeconds)
  if (minutes >= 60n || seconds >= 60n * scale) return 'parts'
  const units = (degrees * secondsPerDegree + minutes * 60n) * scale + seconds
  if (units > limit * secondsPerDegree * scale) return 'range'
  return { units, negative: sign === '-' || hemisphere === 'S' || hemisphere === 'W' }
}

function fixedPoint(units: bigint, places: number, minDigits = 1) {
  const digits = units.toString().padStart(places + minDigits, '0')
  return `${digits.slice(0, -places)}.${digits.slice(-places)}`
}

function round(units: bigint, divisor: bigint) {
  return (units + divisor / 2n) / divisor
}

function formatAngle({ units, negative }: ParsedAngle, output: CoordinateFormat, axis: Axis) {
  if (output === 'decimal') {
    const decimalDegrees = round(units, secondsPerDegree * 10_000n)
    return (negative ? '-' : '') + fixedPoint(decimalDegrees, 8)
  }
  const milliseconds = round(units, 1_000_000_000n)
  const degrees = milliseconds / 3_600_000n
  const minutes = (milliseconds / 60_000n % 60n).toString().padStart(2, '0')
  const seconds = fixedPoint(milliseconds % 60_000n, 3, 2)
  const hemisphere = axis === 'latitude' ? (negative ? 'S' : 'N') : (negative ? 'W' : 'E')
  return `${degrees}° ${minutes}′ ${seconds}″ ${hemisphere}`
}

export function convertCoordinates(format: CoordinateFormat, latitude: string, longitude: string): CoordinateResult {
  const lat = parseAngle(latitude, format, 'latitude')
  if (typeof lat === 'string') return { ok: false, field: 'latitude', error: lat }
  const lon = parseAngle(longitude, format, 'longitude')
  if (typeof lon === 'string') return { ok: false, field: 'longitude', error: lon }
  const output = format === 'decimal' ? 'dms' : 'decimal'
  return { ok: true, value: `${formatAngle(lat, output, 'latitude')}, ${formatAngle(lon, output, 'longitude')}` }
}
