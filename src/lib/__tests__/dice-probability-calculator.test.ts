import { describe, expect, it } from 'vitest'
import { calculateDiceProbability, diceDistributionCsv, formatDicePercent, type DiceInput } from '../dice-probability-calculator'

const example: DiceInput = { count: '2', sides: '6', modifier: '', target: '7' }

function calculate(changes: Partial<DiceInput> = {}) {
  const result = calculateDiceProbability({ ...example, ...changes })
  if (!result.ok) throw new Error(result.field)
  return result
}

describe('dice probability', () => {
  it('computes the exact 2d6 distribution, mean, and inclusive chance of reaching seven', () => {
    const result = calculate()
    expect(result).toMatchObject({ minimum: 2, maximum: 12, mean: 7, successes: 21n, outcomes: 36n })
    expect(result.rows.map(row => row.ways)).toEqual([1n, 2n, 3n, 4n, 5n, 6n, 5n, 4n, 3n, 2n, 1n])
    expect(result.rows.map(row => row.atLeast)).toEqual([36n, 35n, 33n, 30n, 26n, 21n, 15n, 10n, 6n, 3n, 1n])
    expect(diceDistributionCsv(result).split('\r\n')).toContain('7,6,16.666667,21,58.333333')
  })

  it('accepts localized digits and applies a signed modifier once', () => {
    const result = calculate({ count: '２', sides: '६', modifier: '−٣', target: '+۴' })
    expect(result).toMatchObject({ minimum: -1, maximum: 9, mean: 4, successes: 21n })
  })

  it.each([['-10000', 36n], ['2', 36n], ['12', 1n], ['13', 0n], ['12000', 0n]])(
    'handles bounds and out-of-range target %s', (target, successes) => expect(calculate({ target }).successes).toBe(successes),
  )

  it('retains exact 41-digit outcome counts at the upper limits', () => {
    const result = calculate({ count: '20', sides: '100', modifier: '10000', target: '12000' })
    expect(result).toMatchObject({ outcomes: 10n ** 40n, minimum: 10020, maximum: 12000, mean: 11010, successes: 1n })
    expect(result.rows).toHaveLength(1981)
    expect(result.rows.reduce((total, row) => total + row.ways, 0n)).toBe(result.outcomes)
    expect(result.rows.at(-1)).toEqual({ total: 12000, ways: 1n, atLeast: 1n })
  })

  it.each([
    ['count', ''], ['count', '0'], ['count', '21'], ['sides', '1'], ['sides', '101'], ['sides', '6.5'],
    ['modifier', '-10001'], ['modifier', '1e2'], ['target', ''], ['target', '1,000'], ['target', '12001'],
  ] as const)('reports invalid %s input %s', (field, value) => {
    expect(calculateDiceProbability({ ...example, [field]: value })).toEqual({ ok: false, field })
  })

  it('rounds percentages with integer arithmetic and leaves exact counts in the export', () => {
    expect(formatDicePercent(1n, 200_000_000n)).toBe('0.000001')
    expect(formatDicePercent(1n, 200_000_001n)).toBe('0')
    expect(formatDicePercent(36n, 36n)).toBe('100')
  })
})
