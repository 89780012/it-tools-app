import { describe, expect, it } from 'vitest'
import { calculateProportionInterval, maxTrials, type ConfidenceLevel, type ProportionInputs } from '../proportion-confidence-interval'

const sample: ProportionInputs = { successes: '42', trials: '100', confidence: 95 }

function report(successes: string, trials: string, confidence: ConfidenceLevel = 95) {
  const result = calculateProportionInterval({ successes, trials, confidence })
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('calculateProportionInterval', () => {
  it.each([
    ['42', '100', 95, 0.3279838267435474, 0.5179351329695704],
    ['1', '10', 90, 0.0226349087308672, 0.3477186673358583],
    ['1', '10', 99, 0.0118515034110330, 0.5072317712328934],
  ] as const)('computes the two-sided Wilson interval for %s of %s at %s%%', (successes, trials, level, lower, upper) => {
    const result = report(successes, trials, level)
    expect(result).toMatchObject({
      method: 'wilson-score',
      successes: Number(successes),
      trials: Number(trials),
      confidenceLevelPercent: level,
      proportion: Number(successes) / Number(trials),
    })
    expect(result.lowerBound).toBeCloseTo(lower, 14)
    expect(result.upperBound).toBeCloseTo(upper, 14)
  })

  it('accepts common localized digits and surrounding whitespace', () => {
    expect(report(' ４२ ', ' ١۰۰\n')).toEqual(report('42', '100'))
  })

  it('returns exact endpoints for samples with no successes or no failures', () => {
    const none = report('0', '10')
    const all = report('10', '10')
    expect(none).toMatchObject({ proportion: 0, lowerBound: 0 })
    expect(none.upperBound).toBeCloseTo(0.27753279986288915, 14)
    expect(all).toMatchObject({ proportion: 1, upperBound: 1 })
    expect(all.lowerBound).toBeCloseTo(1 - none.upperBound, 14)
    expect(report('0', '1').upperBound).toBeCloseTo(0.7934506856227626, 14)
  })

  it('keeps rare outcomes distinct from exact endpoints at the input limit', () => {
    const trials = String(maxTrials)
    const rareSuccess = report('1', trials, 99)
    const rareFailure = report(String(maxTrials - 1), trials, 99)
    expect(rareSuccess.lowerBound).toBeCloseTo(1.1740546412304576e-10, 23)
    expect(rareSuccess.upperBound).toBeCloseTo(8.51749107960652e-9, 22)
    expect(rareFailure.upperBound).toBeLessThan(1)
    expect(rareFailure.upperBound).toBeCloseTo(1 - rareSuccess.lowerBound, 15)
    expect(rareFailure.lowerBound).toBeCloseTo(1 - rareSuccess.upperBound, 15)
  })

  it.each(['', ' ', '-1', '+1', '1.5', '1e2', '0x10', '1,000', '1 000', '1_000', '1000000001'])(
    'rejects invalid success count %j',
    successes => expect(calculateProportionInterval({ ...sample, successes }))
      .toEqual({ ok: false, field: 'successes', error: 'invalidSuccesses' }),
  )

  it.each(['', '0', '2.0', '1000000001', '9'.repeat(400)])('rejects invalid total %j', trials => {
    expect(calculateProportionInterval({ ...sample, trials }))
      .toEqual({ ok: false, field: 'trials', error: 'invalidTrials' })
  })

  it('rejects more successes than trials', () => {
    expect(calculateProportionInterval({ ...sample, trials: '41' }))
      .toEqual({ ok: false, field: 'successes', error: 'tooManySuccesses' })
  })
})
