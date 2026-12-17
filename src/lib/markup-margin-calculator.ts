import { normalizeDecimalDigits } from './decimal-digits'

export type MarkupMarginInputs = {
  cost: string
  targetPercent: string
  basis: 'markup' | 'margin'
}

export const markupMarginExample: MarkupMarginInputs = {
  cost: '80',
  targetPercent: '25',
  basis: 'markup',
}

function parseHundredths(source: string, maximumWholeDigits: number) {
  const trimmed = source.trim()
  if (trimmed.length > maximumWholeDigits + 3) return undefined
  const normalized = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  const expression = new RegExp(`^(?:\\d{1,${maximumWholeDigits}}|\\d{0,${maximumWholeDigits}}\\.\\d{1,2})$`)
  if (!expression.test(normalized)) return undefined
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0'))
}

function formatHundredths(value: bigint) {
  const digits = value.toString().padStart(3, '0')
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`
}

function formatPercent(value: bigint) {
  return formatHundredths(value).replace(/\.?0+$/, '')
}

function roundedDivision(numerator: bigint, denominator: bigint) {
  // Round nonnegative values to the nearest integer, with ties rounded up.
  return (numerator * 2n + denominator) / (denominator * 2n)
}

function percentage(numerator: bigint, denominator: bigint) {
  const hundredthsOfPercent = roundedDivision(numerator * 10_000n, denominator)
  return formatPercent(hundredthsOfPercent)
}

export function calculateMarkupMargin(input: MarkupMarginInputs) {
  const cost = parseHundredths(input.cost, 12)
  if (cost === undefined) return { ok: false, field: 'cost', error: 'invalidAmount' } as const
  if (cost === 0n) return { ok: false, field: 'cost', error: 'positiveAmount' } as const

  const targetPercent = parseHundredths(input.targetPercent, 5)
  if (targetPercent === undefined) return { ok: false, field: 'targetPercent', error: 'invalidPercent' } as const
  const hundredPercent = 10_000n
  if (input.basis === 'margin' && targetPercent >= hundredPercent) {
    return { ok: false, field: 'targetPercent', error: 'marginBelowHundred' } as const
  }

  const sellingPrice = input.basis === 'markup'
    ? roundedDivision(cost * (hundredPercent + targetPercent), hundredPercent)
    : roundedDivision(cost * hundredPercent, hundredPercent - targetPercent)
  const grossProfit = sellingPrice - cost

  return {
    ok: true,
    report: {
      method: 'price-from-cost',
      pricingBasis: input.basis,
      cost: formatHundredths(cost),
      targetPercent: formatPercent(targetPercent),
      sellingPrice: formatHundredths(sellingPrice),
      grossProfit: formatHundredths(grossProfit),
      markupPercent: percentage(grossProfit, cost),
      grossMarginPercent: percentage(grossProfit, sellingPrice),
    },
  } as const
}
