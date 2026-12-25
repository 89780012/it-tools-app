import { normalizeDecimalDigits } from './decimal-digits'

export const allocationLimits = { total: 1_000_000_000_000, weight: 1_000_000_000_000, items: 100, units: 12_000 } as const
const decimalPlaces = 6
const scale = 10n ** BigInt(decimalPlaces)

type Item = { name: string; weight: string; units: number }
type AllocationIssue =
  | { code: 'total' | 'empty' | 'inputLimit' | 'itemLimit' | 'zeroWeight' }
  | { code: 'format' | 'weight' | 'duplicate'; line: number }
type AllocationResult = { ok: true; total: number; items: Item[] } | { ok: false; issue: AllocationIssue }

function invalid(issue: AllocationIssue): AllocationResult {
  return { ok: false, issue }
}

function parseWeight(text: string) {
  const match = /^(\d+)(?:[.,٫](\d{1,6}))?$/.exec(normalizeDecimalDigits(text))
  if (!match) return
  const whole = Number(match[1])
  const fraction = (match[2] ?? '').replace(/0+$/, '')
  if (whole > allocationLimits.weight || (whole === allocationLimits.weight && fraction)) return
  return {
    scaled: BigInt(whole) * scale + BigInt(fraction.padEnd(decimalPlaces, '0')),
    text: fraction ? `${whole}.${fraction}` : String(whole),
  }
}

export function allocateProportionally(totalText: string, source: string): AllocationResult {
  const normalizedTotal = normalizeDecimalDigits(totalText.trim())
  const total = Number(normalizedTotal)
  if (!/^\d+$/.test(normalizedTotal) || total > allocationLimits.total) return invalid({ code: 'total' })
  if (source.length > allocationLimits.units) return invalid({ code: 'inputLimit' })

  const weights: { name: string; weight: string; scaled: bigint }[] = []
  const names = new Set<string>()
  let weightSum = 0n
  for (const [index, raw] of source.split(/\r\n|\r|\n/).entries()) {
    if (!raw.trim()) continue
    if (weights.length === allocationLimits.items) return invalid({ code: 'itemLimit' })
    const line = index + 1
    const separator = raw.lastIndexOf('=')
    const name = raw.slice(0, separator).trim()
    if (separator < 0 || !name) return invalid({ code: 'format', line })
    const weight = parseWeight(raw.slice(separator + 1).trim())
    if (!weight) return invalid({ code: 'weight', line })
    if (names.has(name)) return invalid({ code: 'duplicate', line })
    names.add(name)
    weights.push({ name, weight: weight.text, scaled: weight.scaled })
    weightSum += weight.scaled
  }
  if (!weights.length) return invalid({ code: 'empty' })
  if (weightSum === 0n) return invalid({ code: 'zeroWeight' })

  const exactTotal = BigInt(total)
  const items: Item[] = []
  let unassigned = total
  const remainders = weights.map(({ name, weight, scaled }, index) => {
    const numerator = exactTotal * scaled
    const units = Number(numerator / weightSum)
    items.push({ name, weight, units })
    unassigned -= units
    return { index, remainder: numerator % weightSum }
  })

  // Every fractional share has the same denominator, so only the remainders need to be compared.
  remainders.sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)
  for (const { index } of remainders.slice(0, unassigned)) items[index].units++
  return { ok: true, total, items }
}
