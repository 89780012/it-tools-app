import { describe, expect, it } from 'vitest'
import { backoffExample, calculateBackoff, type BackoffInputs } from '../exponential-backoff-calculator'

function calculate(overrides: Partial<BackoffInputs> = {}) {
  const result = calculateBackoff({ ...backoffExample, ...overrides })
  expect(result.ok).toBe(true)
  if (result.ok) return result.report
  throw new Error(`Unexpected invalid field: ${result.field}`)
}

describe('exponential backoff', () => {
  it('caps full jitter and calculates the cumulative wait and midpoint', () => {
    const report = calculate()
    expect(report.schedule).toEqual([
      { retry: 1, nominalDelayMs: 500, minimumDelayMs: 0, maximumDelayMs: 500, cumulativeMaxMs: 500 },
      { retry: 2, nominalDelayMs: 1000, minimumDelayMs: 0, maximumDelayMs: 1000, cumulativeMaxMs: 1500 },
      { retry: 3, nominalDelayMs: 2000, minimumDelayMs: 0, maximumDelayMs: 2000, cumulativeMaxMs: 3500 },
      { retry: 4, nominalDelayMs: 4000, minimumDelayMs: 0, maximumDelayMs: 4000, cumulativeMaxMs: 7500 },
      { retry: 5, nominalDelayMs: 5000, minimumDelayMs: 0, maximumDelayMs: 5000, cumulativeMaxMs: 12500 },
    ])
    expect(report).toMatchObject({ minimumWaitMs: 0, expectedWaitMs: 6250, maximumWaitMs: 12500 })
  })

  it('rounds exact powers half up without compounding the rounded delays', () => {
    const report = calculate({ initialDelay: '1', multiplier: '1.50', jitter: 'none' })
    expect(report.schedule.map(row => row.nominalDelayMs)).toEqual([1, 2, 2, 3, 5])
    expect(report).toMatchObject({ minimumWaitMs: 13, expectedWaitMs: 13, maximumWaitMs: 13 })
  })

  it('uses the ceiling of half the capped delay for equal jitter', () => {
    const report = calculate({ initialDelay: '9', maxDelay: '5', jitter: 'equal', retryCount: '1' })
    expect(report.schedule[0]).toEqual({ retry: 1, nominalDelayMs: 5, minimumDelayMs: 3, maximumDelayMs: 5, cumulativeMaxMs: 5 })
    expect(report).toMatchObject({ minimumWaitMs: 3, expectedWaitMs: 4, maximumWaitMs: 5 })
    expect(calculate({ initialDelay: '3', retryCount: '1' }).expectedWaitMs).toBe(1.5)
  })

  it('handles localized digits, a decimal separator and a constant delay', () => {
    expect(calculate({ initialDelay: ' ५ ', maxDelay: '５０', retryCount: '۳', multiplier: '١٫٠٠' }))
      .toMatchObject({ initialDelayMs: 5, maxDelayMs: 50, retryCount: 3, multiplier: 1, maximumWaitMs: 15 })
    expect(calculate({ multiplier: '1,25' }).schedule[1].nominalDelayMs).toBe(625)
  })

  it('keeps the maximum supported total exact', () => {
    const report = calculate({ initialDelay: '86400000', maxDelay: '86400000', multiplier: '10', retryCount: '100' })
    expect(report.schedule).toHaveLength(100)
    expect(report.schedule.at(-1)?.cumulativeMaxMs).toBe(8_640_000_000)
    expect(report.expectedWaitMs).toBe(4_320_000_000)
  })

  it.each([
    ['initialDelay', ''], ['initialDelay', '0'], ['initialDelay', '1e3'], ['initialDelay', '+5'],
    ['initialDelay', '100.5'], ['maxDelay', '86400001'], ['maxDelay', '1 000'],
    ['multiplier', '0.99'], ['multiplier', '10.01'], ['multiplier', '2.003'], ['multiplier', '1,5.0'],
    ['retryCount', '0'], ['retryCount', '101'], ['retryCount', '1.5'],
  ] as const)('rejects invalid %s value %j', (field, value) => {
    expect(calculateBackoff({ ...backoffExample, [field]: value })).toEqual({ ok: false, field })
  })
})
