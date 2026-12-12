import { normalizeDecimalDigits } from './decimal-digits'

export const diceFields = ['count', 'sides', 'modifier', 'target'] as const
export type DiceField = typeof diceFields[number]
export type DiceInput = Record<DiceField, string>

const bounds: Record<DiceField, readonly [number, number]> = {
  count: [1, 20],
  sides: [2, 100],
  modifier: [-10000, 10000],
  target: [-10000, 12000],
}

function readInteger(input: string, field: DiceField) {
  const normalized = normalizeDecimalDigits(input.trim()).replace(/^−/, '-')
  if (!normalized && field === 'modifier') return 0
  if (!/^[+-]?\d{1,5}$/.test(normalized)) return undefined
  const value = Number(normalized)
  const [min, max] = bounds[field]
  return value >= min && value <= max ? value : undefined
}

export function calculateDiceProbability(input: DiceInput) {
  const values = {} as Record<DiceField, number>
  for (const field of diceFields) {
    const value = readInteger(input[field], field)
    if (value === undefined) return { ok: false, field } as const
    values[field] = value
  }

  const { count, sides, modifier, target } = values
  // Index zero represents the minimum roll. Each die adds an offset of 0 to sides − 1.
  let ways = [1n]
  for (let die = 0; die < count; die++) {
    const previous = ways
    let window = 0n
    ways = Array.from({ length: previous.length + sides - 1 }, (_, index) => {
      window += (previous[index] ?? 0n) - (previous[index - sides] ?? 0n)
      return window
    })
  }

  const minimum = count + modifier
  const maximum = count * sides + modifier
  const outcomes = BigInt(sides) ** BigInt(count)
  let cumulative = outcomes
  const rows = ways.map((waysAtTotal, index) => {
    const total = minimum + index
    const row = { total, ways: waysAtTotal, atLeast: cumulative }
    cumulative -= waysAtTotal
    return row
  })
  const successes = rows[Math.max(0, target - minimum)]?.atLeast ?? 0n
  return { ok: true, minimum, maximum, mean: count * (sides + 1) / 2 + modifier, successes, outcomes, rows } as const
}

type Distribution = Extract<ReturnType<typeof calculateDiceProbability>, { ok: true }>

export function formatDicePercent(numerator: bigint, denominator: bigint) {
  // Round a percentage to six decimal places with integer arithmetic.
  const rounded = (numerator * 100_000_000n + denominator / 2n) / denominator
  const fraction = (rounded % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  return `${rounded / 1_000_000n}${fraction ? `.${fraction}` : ''}`
}

export function diceDistributionCsv(result: Distribution) {
  return [
    'total,outcomes,probability_percent,at_least_outcomes,at_least_percent',
    ...result.rows.map(({ total, ways, atLeast }) => [
      total, ways, formatDicePercent(ways, result.outcomes), atLeast, formatDicePercent(atLeast, result.outcomes),
    ].join(',')),
  ].join('\r\n')
}
