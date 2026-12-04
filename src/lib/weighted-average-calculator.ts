export const WEIGHTED_AVERAGE_MAX_LINES = 1000
export const WEIGHTED_AVERAGE_MAX_LENGTH = 50_000
const decimalPlaces = 6
const scale = 10n ** BigInt(decimalPlaces)
const max = 1_000_000_000n * scale
const digitSets = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '０１２３４５６７８９']

export type WeightedAverageResult =
  | { ok: true; average: bigint; totalWeight: bigint; count: number }
  | { ok: false; error: 'length' | 'lines' | 'empty' | 'zeroWeight' }
  | { ok: false; error: 'pair' | 'value' | 'weight'; line: number }

function parseDecimal(token: string): bigint | undefined {
  const text = token
    .replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(digitSets.find(set => set.includes(digit))!.indexOf(digit)))
    .replace(/[,٫．，]/g, '.')
    .replace(/[−－]/g, '-')
    .replace(/＋/g, '+')
  if (!/^[+-]?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(text)) return undefined
  const [integer, fraction = ''] = text.replace(/^[+-]/, '').split('.')
  const whole = integer.replace(/^0+/, '')
  if (whole.length > 10) return undefined
  const value = BigInt(`${whole || '0'}${fraction.padEnd(decimalPlaces, '0')}`)
  if (value <= max) return text.startsWith('-') ? -value : value
}

export function calculateWeightedAverage(input: string): WeightedAverageResult {
  if (input.length > WEIGHTED_AVERAGE_MAX_LENGTH) return { ok: false, error: 'length' }
  const lines = input.split(/\r\n|[\r\n]/)
  if (lines.length > WEIGHTED_AVERAGE_MAX_LINES) return { ok: false, error: 'lines' }

  let totalWeight = 0n
  let weightedSum = 0n
  let count = 0
  for (const [index, source] of lines.entries()) {
    const text = source.trim()
    if (!text) continue
    const line = index + 1
    const tokens = text.split(/\s*[;؛；]\s*|\s+/)
    if (tokens.length !== 2 || tokens.some(token => !token)) return { ok: false, error: 'pair', line }
    const value = parseDecimal(tokens[0])
    if (value === undefined) return { ok: false, error: 'value', line }
    const weight = parseDecimal(tokens[1])
    if (weight === undefined || weight < 0n) return { ok: false, error: 'weight', line }
    totalWeight += weight
    weightedSum += value * weight
    count++
  }
  if (!count) return { ok: false, error: 'empty' }
  if (!totalWeight) return { ok: false, error: 'zeroWeight' }

  const magnitude = weightedSum < 0n ? -weightedSum : weightedSum
  const rounded = (magnitude + totalWeight / 2n) / totalWeight
  return { ok: true, average: weightedSum < 0n ? -rounded : rounded, totalWeight, count }
}

export function formatWeightedDecimal(value: bigint, locale: string): string {
  const format = new Intl.NumberFormat(locale)
  const magnitude = value < 0n ? -value : value
  const whole = magnitude / scale
  const fraction = (magnitude % scale).toString().padStart(decimalPlaces, '0').replace(/0+$/, '')
  const signedWhole = value < 0n ? (whole ? -whole : -0) : whole
  if (!fraction) return format.format(signedWhole)

  const decimal = format.formatToParts(1.1).find(part => part.type === 'decimal')!.value
  const digits = new Intl.NumberFormat(locale, {
    useGrouping: false, minimumIntegerDigits: fraction.length,
  }).format(Number(fraction))
  return `${format.format(signedWhole)}${decimal}${digits}`
}
