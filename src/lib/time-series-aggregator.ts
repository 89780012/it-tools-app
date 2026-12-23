import { parseCalendarDay } from './date-duration'
import { normalizeDecimalDigits } from './decimal-digits'
import { parseTable } from './table-data'

export const timeSeriesTextLimit = 500_000
export const timeSeriesSampleLimit = 5_000
export const timeSeriesBucketLimit = 2_000
export const timeSeriesExample = [
  'timestamp,value',
  '2026-01-12T09:07:00Z,3.5',
  '2026-01-12T10:01:00+01:00,2.5',
  '2026-01-12T09:15:00Z,4',
  '2026-01-12T09:45:00Z,8',
].join('\n')

const timestampPattern = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/
const valuePattern = /^([+-]?)(\d*)(?:\.(\d{1,6}))?$/
const scale = 1_000_000n
const magnitudeLimit = 1_000_000_000n * scale
const lastInstant = Date.UTC(10_000, 0, 1) - 1

function parseTimestamp(source: string) {
  const match = timestampPattern.exec(source)
  if (!match) return undefined
  const [, date, hours, minutes, seconds, fraction = '', zone] = match
  const day = parseCalendarDay(date)
  const [hour, minute, second] = [hours, minutes, seconds].map(Number)
  if (day === undefined || hour > 23 || minute > 59 || second > 59) return undefined

  let offsetMinutes = 0
  if (zone !== 'Z') {
    const zoneHours = Number(zone.slice(1, 3))
    const zoneMinutes = Number(zone.slice(4))
    if (zoneHours > 23 || zoneMinutes > 59) return undefined
    offsetMinutes = (zoneHours * 60 + zoneMinutes) * (zone[0] === '-' ? -1 : 1)
  }

  const time = day * 86_400_000 + (hour * 60 + minute - offsetMinutes) * 60_000
    + second * 1000 + Number(fraction.padEnd(3, '0'))
  return time >= 0 && time <= lastInstant ? time : undefined
}

function parseValue(source: string) {
  const match = valuePattern.exec(source)
  if (!match) return undefined
  const [, sign, whole, fraction = ''] = match
  if (!whole && !fraction) return undefined
  const digits = whole.replace(/^0+/, '')
  if (digits.length > 10) return undefined
  const magnitude = BigInt(digits + fraction.padEnd(6, '0'))
  if (magnitude > magnitudeLimit) return undefined
  return sign === '-' ? -magnitude : magnitude
}

function decimalText(value: bigint) {
  const negative = value < 0n
  const magnitude = negative ? -value : value
  const whole = magnitude / scale
  const fraction = (magnitude % scale).toString().padStart(6, '0').replace(/0+$/, '')
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
}

type BucketTotals = { count: number; sum: bigint; min: bigint; max: bigint }
export const seriesColumns = ['start_utc', 'count', 'sum', 'mean', 'min', 'max'] as const
type SeriesRow = Record<typeof seriesColumns[number], string>
export type TimeSeriesReport = { samples: number; emptyBuckets: number; rows: SeriesRow[] }
type SeriesFailure =
  | { ok: false; field: 'interval'; error: 'interval' | 'bucketLimit' }
  | { ok: false; field: 'source'; error: 'length' | 'header' | 'csv' | 'required' | 'sampleLimit' }
  | { ok: false; field: 'source'; error: 'timestamp' | 'value'; record: number }

function makeRow(start: number, totals: BucketTotals | undefined): SeriesRow {
  const start_utc = new Date(start).toISOString().replace('.000Z', 'Z')
  if (!totals) return { start_utc, count: '0', sum: '', mean: '', min: '', max: '' }

  const { count, sum, min, max } = totals
  const divisor = BigInt(count)
  // Round the magnitude to the nearest scaled unit, with ties away from zero.
  const mean = sum < 0n ? -((-sum + divisor / 2n) / divisor) : (sum + divisor / 2n) / divisor
  return {
    start_utc, count: String(count), sum: decimalText(sum), mean: decimalText(mean),
    min: decimalText(min), max: decimalText(max),
  }
}

export function aggregateTimeSeries(
  source: string, interval: string, includeEmpty: boolean,
): { ok: true; report: TimeSeriesReport } | SeriesFailure {
  const digits = normalizeDecimalDigits(interval.trim())
  const minutes = Number(digits)
  if (!/^\d{1,4}$/.test(digits) || minutes < 1 || minutes > 1440) {
    return { ok: false, field: 'interval', error: 'interval' }
  }
  if (source.length > timeSeriesTextLimit) return { ok: false, field: 'source', error: 'length' }
  if (!source.trim()) return { ok: false, field: 'source', error: 'required' }

  let table: ReturnType<typeof parseTable>
  try {
    table = parseTable(source, ',')
  } catch {
    return { ok: false, field: 'source', error: 'csv' }
  }
  const { columns, rows } = table
  if (columns.length !== 2 || columns[0].trim() !== 'timestamp' || columns[1].trim() !== 'value') {
    return { ok: false, field: 'source', error: 'header' }
  }
  if (!rows.length) return { ok: false, field: 'source', error: 'required' }
  if (rows.length > timeSeriesSampleLimit) return { ok: false, field: 'source', error: 'sampleLimit' }

  const step = minutes * 60_000
  const buckets = new Map<number, BucketTotals>()
  for (const [index, [timestamp, value]] of rows.entries()) {
    const time = parseTimestamp(timestamp.trim())
    const numeric = parseValue(value.trim())
    if (time === undefined) return { ok: false, field: 'source', error: 'timestamp', record: index + 1 }
    if (numeric === undefined) return { ok: false, field: 'source', error: 'value', record: index + 1 }

    const start = Math.floor(time / step) * step
    const totals = buckets.get(start)
    if (totals) {
      totals.count++
      totals.sum += numeric
      if (numeric < totals.min) totals.min = numeric
      if (numeric > totals.max) totals.max = numeric
    } else {
      buckets.set(start, { count: 1, sum: numeric, min: numeric, max: numeric })
    }
  }

  const starts = [...buckets.keys()].sort((a, b) => a - b)
  const first = starts[0]
  const count = includeEmpty ? (starts[starts.length - 1] - first) / step + 1 : starts.length
  if (count > timeSeriesBucketLimit) return { ok: false, field: 'interval', error: 'bucketLimit' }
  const outputStarts = includeEmpty ? Array.from({ length: count }, (_, index) => first + index * step) : starts
  return {
    ok: true,
    report: {
      samples: rows.length, emptyBuckets: count - starts.length,
      rows: outputStarts.map(start => makeRow(start, buckets.get(start))),
    },
  }
}

export function timeSeriesCsv(report: TimeSeriesReport) {
  return [seriesColumns.join(','), ...report.rows.map(row => seriesColumns.map(column => row[column]).join(','))]
    .join('\r\n') + '\r\n'
}
