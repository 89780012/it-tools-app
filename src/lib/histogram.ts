import { normalizeDecimalDigits } from './decimal-digits'

export const histogramLimits = { characters: 200_000, samples: 10_000, bins: 50, magnitude: 1_000_000_000, places: 6 } as const
export const histogramExample = '12, 15, 16, 19\n20, 21, 22, 24\n25, 26, 28, 30\n30, 33, 36, 44'

const scale = 10n ** BigInt(histogramLimits.places)
const maximum = BigInt(histogramLimits.magnitude) * scale
const decimalPattern = /^([+-]?)(\d*)(?:\.(\d{0,6}))?$/

type Binning = { mode: 'auto' } | { mode: 'fixed'; start: string; width: string; count: string }
type HistogramBin = { lower: string; upper: string; upperInclusive: boolean; count: number }
export type HistogramReport = { samples: number; bins: HistogramBin[]; below: number; above: number }
type HistogramResult =
  | { ok: true; report: HistogramReport }
  | { ok: false; field: 'source'; error: 'textLimit' | 'sampleLimit' | 'empty' }
  | { ok: false; field: 'source'; error: 'sample'; index: number }
  | { ok: false; field: 'start' | 'width' | 'count'; error: 'start' | 'width' | 'count' }

function readDecimal(source: string) {
  const match = decimalPattern.exec(normalizeDecimalDigits(source.trim()).replaceAll('−', '-'))
  if (!match) return undefined
  const [, sign, whole, fraction = ''] = match
  if (!whole && !fraction) return undefined
  const digits = whole.replace(/^0+/, '')
  if (digits.length > String(histogramLimits.magnitude).length) return undefined
  const magnitude = BigInt(digits + fraction.padEnd(histogramLimits.places, '0'))
  if (magnitude > maximum) return undefined
  return sign === '-' ? -magnitude : magnitude
}

function decimalText(scaled: bigint) {
  const negative = scaled < 0n
  const magnitude = negative ? -scaled : scaled
  const fraction = (magnitude % scale).toString().padStart(histogramLimits.places, '0').replace(/0+$/, '')
  return `${negative ? '-' : ''}${magnitude / scale}${fraction ? `.${fraction}` : ''}`
}

const ceilDivide = (value: bigint, divisor: bigint) => (value + divisor - 1n) / divisor

export function makeHistogram(source: string, binning: Binning): HistogramResult {
  if (source.length > histogramLimits.characters) return { ok: false, field: 'source', error: 'textLimit' }
  const tokens = source.split(/[\s,;]+/u).filter(Boolean)
  if (!tokens.length) return { ok: false, field: 'source', error: 'empty' }
  if (tokens.length > histogramLimits.samples) return { ok: false, field: 'source', error: 'sampleLimit' }

  const samples: bigint[] = []
  let minimum = maximum
  let highest = -maximum
  for (const [index, token] of tokens.entries()) {
    const sample = readDecimal(token)
    if (sample === undefined) return { ok: false, field: 'source', error: 'sample', index: index + 1 }
    samples.push(sample)
    if (sample < minimum) minimum = sample
    if (sample > highest) highest = sample
  }

  let start: bigint, width: bigint, count: number
  if (binning.mode === 'fixed') {
    const fixedStart = readDecimal(binning.start)
    if (fixedStart === undefined) return { ok: false, field: 'start', error: 'start' }
    const fixedWidth = readDecimal(binning.width)
    if (fixedWidth === undefined || fixedWidth <= 0n) return { ok: false, field: 'width', error: 'width' }
    const digits = normalizeDecimalDigits(binning.count.trim())
    count = Number(digits)
    if (!/^\d+$/.test(digits) || count < 1 || count > histogramLimits.bins) {
      return { ok: false, field: 'count', error: 'count' }
    }
    start = fixedStart
    width = fixedWidth
  } else {
    const target = Math.min(histogramLimits.bins, Math.ceil(Math.sqrt(samples.length)))
    const range = highest - minimum
    start = minimum
    // Round widths up to the smallest supported decimal unit, then keep only
    // the bins needed to span the data. Identical values get one nonzero bin.
    width = range === 0n ? 1n : ceilDivide(range, BigInt(target))
    count = range === 0n ? 1 : Number(ceilDivide(range, width))
  }

  const end = start + BigInt(count) * width
  const frequencies = Array<number>(count).fill(0)
  let below = 0
  let above = 0
  for (const sample of samples) {
    if (sample < start) below++
    else if (sample > end) above++
    else frequencies[sample === end ? count - 1 : Number((sample - start) / width)]++
  }

  const bins = frequencies.map((frequency, index) => {
    const lower = start + BigInt(index) * width
    return { lower: decimalText(lower), upper: decimalText(lower + width), upperInclusive: index === count - 1, count: frequency }
  })
  return { ok: true, report: { samples: samples.length, bins, below, above } }
}

export function histogramCsv({ bins, below, above }: HistogramReport) {
  return [
    'type,lower,upper,lower_inclusive,upper_inclusive,count',
    `below,,${bins[0].lower},,false,${below}`,
    ...bins.map(bin => `bin,${bin.lower},${bin.upper},true,${bin.upperInclusive},${bin.count}`),
    `above,${bins[bins.length - 1].upper},,false,,${above}`,
    '',
  ].join('\r\n')
}
