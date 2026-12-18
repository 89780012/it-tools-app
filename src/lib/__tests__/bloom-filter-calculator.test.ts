import { describe, expect, it } from 'vitest'
import { calculateBloomFilter } from '../bloom-filter-calculator'

describe('calculateBloomFilter', () => {
  it('sizes a practical filter and reports the rate at the rounded size', () => {
    const result = calculateBloomFilter({ items: '1000000', target: '1' })
    expect(result).toMatchObject({
      ok: true,
      report: {
        expectedDistinctItems: 1_000_000,
        targetFalsePositivePercent: 1,
        bitCount: 9_592_960,
        byteCount: 1_199_120,
        hashCount: 7,
      },
    })
    if (result.ok) {
      expect(result.report.estimatedFalsePositivePercent).toBeCloseTo(0.9999976297606677, 13)
      expect(result.report.expectedFillPercent).toBeCloseTo(51.794729254302, 12)
    }
  })

  it.each([
    ['1', '50', 1, 1],
    ['1', '12.5', 1, 1], // Exactly equals the target, so one byte suffices.
    ['2', '20', 1, 2], // One hash misses the target and more hashes tie on bytes.
    ['10', '99', 1, 1],
    ['100', '0.1', 180, 10],
    ['1', '0.000001', 5, 20],
    ['1000000000', '0.000001', 4_792_896_861, 27],
  ])('sizes %s distinct items at %s percent', (items, target, byteCount, hashCount) => {
    const result = calculateBloomFilter({ items, target })
    expect(result).toMatchObject({ ok: true, report: { byteCount, bitCount: byteCount * 8, hashCount } })
    if (result.ok) expect(result.report.estimatedFalsePositivePercent).toBeLessThanOrEqual(Number(target) + 1e-12)
  })

  it('finds the first passing byte count and the lowest passing hash count in a discrete search', () => {
    for (const n of [2, 7, 23]) {
      for (const p of [0.1, 1.5, 8, 20, 50]) {
        const result = calculateBloomFilter({ items: String(n), target: String(p) })
        let smallest: { bytes: number; hashes: number } | undefined
        for (let bytes = 1; bytes <= 100 && !smallest; bytes++) {
          for (let hashes = 1; hashes <= 44; hashes++) {
            const rate = 100 * (1 - (1 - 1 / (8 * bytes)) ** (n * hashes)) ** hashes
            if (rate <= p) {
              smallest = { bytes, hashes }
              break
            }
          }
        }
        expect(smallest).toBeDefined()
        expect(result).toMatchObject({ ok: true, report: { byteCount: smallest?.bytes, hashCount: smallest?.hashes } })
      }
    }
  })

  it.each([
    ['１００', '０．１'],
    ['١٠٠', '٠٫١'],
    ['۱۰۰', '۰٫۱'],
    ['१००', '०,१'],
    [' 100 ', '.1'],
  ])('accepts localized digits and decimal separators (%s, %s)', (items, target) => {
    expect(calculateBloomFilter({ items, target })).toEqual(calculateBloomFilter({ items: '100', target: '0.1' }))
  })

  it.each(['', '0', '-1', '1.5', '1,000', '1e4', '1000000001'])('rejects item count %j', items => {
    expect(calculateBloomFilter({ items, target: '1' })).toEqual({ ok: false, field: 'items' })
  })

  it.each(['', '0', '-1', '1%', '1e-3', '0.0000009', '99.000001', '100', '1.2,3'])('rejects target %j', target => {
    expect(calculateBloomFilter({ items: '100', target })).toEqual({ ok: false, field: 'target' })
  })
})
