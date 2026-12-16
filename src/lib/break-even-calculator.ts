import { normalizeDecimalDigits } from './decimal-digits'

export const breakEvenFields = ['fixedCosts', 'sellingPrice', 'variableCost', 'targetProfit'] as const
export type BreakEvenField = typeof breakEvenFields[number]
export type BreakEvenInputs = Record<BreakEvenField, string>

export const breakEvenExample: BreakEvenInputs = {
  fixedCosts: '850', sellingPrice: '24.50', variableCost: '9.20', targetProfit: '500',
}

function parseMoney(source: string) {
  const trimmed = source.trim()
  if (trimmed.length > 15) return undefined
  const normalized = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  if (!/^(?:\d{1,12}|\d{0,12}\.\d{1,2})$/.test(normalized)) return undefined
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0'))
}

function formatMoney(hundredths: bigint) {
  const absolute = hundredths < 0n ? -hundredths : hundredths
  const digits = absolute.toString().padStart(3, '0')
  return `${hundredths < 0n ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

export function calculateBreakEven(input: BreakEvenInputs) {
  const amounts = {} as Record<BreakEvenField, bigint>
  const hasTarget = input.targetProfit.trim() !== ''
  for (const field of breakEvenFields) {
    const amount = field === 'targetProfit' && !hasTarget ? 0n : parseMoney(input[field])
    if (amount === undefined) return { ok: false, field, error: 'amount' } as const
    if (field === 'sellingPrice' && amount === 0n) return { ok: false, field, error: 'price' } as const
    amounts[field] = amount
  }
  const { fixedCosts, sellingPrice, variableCost, targetProfit } = amounts
  const contribution = sellingPrice - variableCost

  function milestone(goal: bigint) {
    const needed = fixedCosts + goal
    if (needed > 0n && contribution <= 0n) return null
    const units = needed === 0n ? 0n : (needed + contribution - 1n) / contribution
    return {
      minimumUnits: units.toString(),
      revenue: formatMoney(units * sellingPrice),
      profit: formatMoney(units * contribution - fixedCosts),
    }
  }

  return {
    ok: true,
    report: {
      fixedCosts: formatMoney(fixedCosts),
      sellingPrice: formatMoney(sellingPrice),
      variableCost: formatMoney(variableCost),
      contributionPerUnit: formatMoney(contribution),
      breakEven: milestone(0n),
      profitTarget: hasTarget ? { targetProfit: formatMoney(targetProfit), milestone: milestone(targetProfit) } : null,
    },
  } as const
}
