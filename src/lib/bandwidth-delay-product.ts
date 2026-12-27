import { normalizeDecimalDigits } from './decimal-digits'

const rateFactors = { Mbps: 1_000_000n, Gbps: 1_000_000_000n } as const
const windowFactors = { B: 1n, KiB: 1_024n, MiB: 1_048_576n } as const
export const rateUnits = ['Mbps', 'Gbps'] as const satisfies readonly (keyof typeof rateFactors)[]
export const windowUnits = ['B', 'KiB', 'MiB'] as const satisfies readonly (keyof typeof windowFactors)[]
export const bdpLimits = { rate: 1_000_000, rtt: 1_000_000, window: 1_000_000_000 } as const
export type BdpInput = {
  rate: string
  rateUnit: typeof rateUnits[number]
  rtt: string
  window: string
  windowUnit: typeof windowUnits[number]
}

type Field = keyof typeof bdpLimits
type Issue = { ok: false; field: Field; code: 'required' | 'decimal' | 'integer' | 'range' }
type Report = {
  ok: true
  inFlightBytes: number
  minimumWindow: bigint
  comparison?: { throughputMbps: number; utilization: number }
}

const decimalScale = 1_000_000n
const bytesDenominator = decimalScale ** 2n * 8_000n

function readAmount(input: string, field: Field, wholeOnly = false): bigint | Issue {
  const invalidFormat = wholeOnly ? 'integer' : 'decimal'
  if (input.length > 64) return { ok: false, field, code: invalidFormat }
  const value = normalizeDecimalDigits(input.trim()).replace(/[,٫]/g, '.')
  if (!value) return { ok: false, field, code: 'required' }
  const match = (wholeOnly ? /^-?(\d+)$/ : /^-?(\d+)(?:\.(\d{1,6}))?$/).exec(value)
  if (!match) return { ok: false, field, code: invalidFormat }
  const scale = wholeOnly ? 1n : decimalScale
  const fraction = match[2] ? BigInt(match[2].padEnd(6, '0')) : 0n
  const amount = BigInt(match[1]) * scale + fraction
  if (value.startsWith('-') || amount === 0n || amount > BigInt(bdpLimits[field]) * scale) {
    return { ok: false, field, code: 'range' }
  }
  return amount
}

export function calculateBandwidthDelayProduct(input: BdpInput): Report | Issue {
  const rate = readAmount(input.rate, 'rate')
  if (typeof rate !== 'bigint') return rate
  const rtt = readAmount(input.rtt, 'rtt')
  if (typeof rtt !== 'bigint') return rtt

  // Rate is in bits per second and RTT in milliseconds. Keep the exact fraction for the ceiling.
  const rateBitsPerSecond = rate * rateFactors[input.rateUnit]
  const bytesNumerator = rateBitsPerSecond * rtt
  const report: Report = {
    ok: true,
    inFlightBytes: Number(bytesNumerator) / Number(bytesDenominator),
    minimumWindow: (bytesNumerator + bytesDenominator - 1n) / bytesDenominator,
  }
  if (input.window.length <= 64 && !input.window.trim()) return report
  const window = readAmount(input.window, 'window', true)
  if (typeof window !== 'bigint') return window

  const windowNumerator = window * windowFactors[input.windowUnit] * bytesDenominator
  const utilization = windowNumerator >= bytesNumerator ? 1 : Number(windowNumerator) / Number(bytesNumerator)
  report.comparison = {
    throughputMbps: Number(rateBitsPerSecond) / Number(decimalScale * rateFactors.Mbps) * utilization,
    utilization,
  }
  return report
}
