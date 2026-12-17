import { describe, expect, it } from 'vitest'
import { calculateSampleSize, type SampleSizeInputs } from '../ab-test-sample-size-calculator'

const example: SampleSizeInputs = { baseline: '10', target: '12', confidence: 95, power: 80 }

function report(overrides: Partial<SampleSizeInputs> = {}) {
  const result = calculateSampleSize({ ...example, ...overrides })
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('A/B test sample size', () => {
  it('rounds up the estimate for each group before doubling it', () => {
    expect(report()).toEqual({
      method: 'two-sided-normal-approximation-equal-allocation',
      baselineRatePercent: 10,
      targetRatePercent: 12,
      confidenceLevelPercent: 95,
      powerPercent: 80,
      changePercentagePoints: 2,
      relativeChangePercent: 20,
      sampleSizePerGroup: 3841,
      totalSampleSize: 7682,
      lowExpectedCount: false,
    })
  })

  it('preserves the direction of the effect when the expected rate drops', () => {
    expect(report({ baseline: '12', target: '10' })).toMatchObject({
      changePercentagePoints: -2,
      relativeChangePercent: -200 / 12,
      sampleSizePerGroup: 3841,
    })
  })

  it('increases the estimate with confidence or power and keeps precision near a rounding boundary', () => {
    expect(report({ confidence: 99 }).sampleSizePerGroup).toBeGreaterThan(3841)
    expect(report({ power: 95 }).sampleSizePerGroup).toBeGreaterThan(3841)
    expect(report({ confidence: 99, power: 95 }).sampleSizePerGroup).toBe(8717)
    // The unrounded independent reference value is 4173.00014348.
    expect(report({ baseline: '2', target: '3', confidence: 90, power: 90 }).sampleSizePerGroup).toBe(4174)
  })

  it('accepts localized digits and decimal separators', () => {
    const expected = report({ baseline: '10.25', target: '12.75' })
    expect(report({ baseline: ' ١٠٫٢٥ ', target: '१२,७५' })).toEqual(expected)
    expect(report({ baseline: '１０．２５', target: '۱۲٫۷۵' })).toEqual(expected)
  })

  it.each(['', '0', '100', '-1', '2e1', '10%', '0.009', '1,000', '10..5', 'NaN'])(
    'rejects an invalid baseline %j',
    baseline => {
      expect(calculateSampleSize({ ...example, baseline })).toEqual({
        ok: false, field: 'baseline', error: 'invalidRate',
      })
    },
  )

  it('identifies an invalid target or a zero detectable difference', () => {
    expect(calculateSampleSize({ ...example, target: '100.01' })).toEqual({
      ok: false, field: 'target', error: 'invalidRate',
    })
    expect(calculateSampleSize({ ...example, target: '١٠٫٠٠' })).toEqual({
      ok: false, field: 'target', error: 'equalRates',
    })
  })

  it('handles the smallest supported change without losing the integer result', () => {
    expect(report({ baseline: '49.99', target: '50', confidence: 99, power: 95 })).toMatchObject({
      changePercentagePoints: 0.01,
      sampleSizePerGroup: 890708208,
      totalSampleSize: 1781416416,
      lowExpectedCount: false,
    })
  })

  it('flags sparse outcomes using the actual rounded group size', () => {
    const sparse = report({ baseline: '.01', target: '99.99' })
    expect(sparse.sampleSizePerGroup).toBe(2)
    expect(sparse.totalSampleSize).toBe(4)
    expect(sparse.lowExpectedCount).toBe(true)
    expect(report({ baseline: '99.99', target: '.01' }).lowExpectedCount).toBe(true)
    expect(report({ baseline: '.01', target: '.02' }).lowExpectedCount).toBe(false)
  })
})
