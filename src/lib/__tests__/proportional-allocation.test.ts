import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { allocateProportionally, allocationLimits } from '../proportional-allocation'

describe('allocateProportionally', () => {
  it('assigns the extra unit by remainder size rather than by weight size', () => {
    expect(allocateProportionally('11', 'North = 5\nSouth = 3\nCentral = 1')).toEqual({
      ok: true,
      total: 11,
      items: [
        { name: 'North', weight: '5', units: 6 },
        { name: 'South', weight: '3', units: 4 },
        { name: 'Central', weight: '1', units: 1 },
      ],
    })
  })

  it('breaks ties by input order and assigns zero to zero-weight items', () => {
    const ranked = allocateProportionally('2', 'Skip=0\nZ=1\nA=1\nB=1')
    expect(ranked.ok && ranked.items.map(item => item.units)).toEqual([0, 1, 1, 0])
    const zero = allocateProportionally('0', 'A=0.1\nB=3')
    expect(zero.ok && zero.items.map(item => item.units)).toEqual([0, 0])
  })

  it('distinguishes remainders that floating-point weights would round to a tie', () => {
    const result = allocateProportionally('1', 'First=999999999999.999999\nSecond=1000000000000.000000')
    expect(result.ok && result.items).toEqual([
      { name: 'First', weight: '999999999999.999999', units: 0 },
      { name: 'Second', weight: '1000000000000', units: 1 },
    ])
  })

  it('handles localized digits and decimals, mixed line breaks and an equals sign in a name', () => {
    expect(allocateProportionally('१२', 'Área = Norte = ٣٫٥٠\r\n\r仓库 = ０,５')).toEqual({
      ok: true,
      total: 12,
      items: [
        { name: 'Área = Norte', weight: '3.5', units: 11 },
        { name: '仓库', weight: '0.5', units: 1 },
      ],
    })
  })

  it.each(['', '-1', '1.0', '1e3', '+1', '1,000', '1000000000001'])('rejects invalid total %j', total => {
    expect(allocateProportionally(total, 'A=1')).toEqual({ ok: false, issue: { code: 'total' } })
  })

  it.each([
    ['\r\n\t', { code: 'empty' }],
    ['A=0\nB=0.000000', { code: 'zeroWeight' }],
    ['A=1\n\nB 2', { code: 'format', line: 3 }],
    ['=2', { code: 'format', line: 1 }],
    ['A=', { code: 'weight', line: 1 }],
    ['A=-0.1', { code: 'weight', line: 1 }],
    ['A=1e2', { code: 'weight', line: 1 }],
    ['A=1,000.0', { code: 'weight', line: 1 }],
    ['A=0.0000001', { code: 'weight', line: 1 }],
    ['A=1000000000000.000001', { code: 'weight', line: 1 }],
    ['A=1\n\n A = 2', { code: 'duplicate', line: 3 }],
  ] as const)('reports item list errors in %j', (source, issue) => {
    expect(allocateProportionally('1', source)).toEqual({ ok: false, issue })
  })

  it('accepts the maximum item count, input length and total, and rejects oversized inputs', () => {
    const source = Array.from({ length: allocationLimits.items }, (_, index) => `Item ${index}=1`).join('\n')
    const result = allocateProportionally(String(allocationLimits.total), source.padEnd(allocationLimits.units))
    expect(result.ok && result.items).toHaveLength(allocationLimits.items)
    expect(result.ok && result.items.every(item => item.units === 10_000_000_000)).toBe(true)
    expect(allocateProportionally('5', `${source}\nOverflow=1`)).toEqual({ ok: false, issue: { code: 'itemLimit' } })
    expect(allocateProportionally('5', source.padEnd(allocationLimits.units + 1))).toEqual({
      ok: false, issue: { code: 'inputLimit' },
    })
  })

  it('preserves the total and assigns either the floor or ceiling of each exact share', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: allocationLimits.total }),
      fc.array(fc.integer({ min: 0, max: 1_000_000 }), { minLength: 1, maxLength: 20 }),
      (total, weights) => {
        const weightSum = BigInt(weights.reduce((sum, weight) => sum + weight, 0))
        fc.pre(weightSum > 0n)
        const source = weights.map((weight, index) => `Item ${index} = ${weight}`).join('\n')
        const result = allocateProportionally(String(total), source)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.items.reduce((sum, item) => sum + item.units, 0)).toBe(total)
        result.items.forEach((item, index) => {
          const numerator = BigInt(total) * BigInt(weights[index])
          const floor = numerator / weightSum
          const ceiling = (numerator + weightSum - 1n) / weightSum
          expect([floor, ceiling]).toContain(BigInt(item.units))
        })
      },
    ))
  })
})
