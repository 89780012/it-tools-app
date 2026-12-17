import { normalizeDecimalDigits } from './decimal-digits'

export const rateFields = ['baseline', 'target'] as const
type RateField = typeof rateFields[number]

export const confidenceLevels = [90, 95, 99] as const
export const powerLevels = [80, 90, 95] as const

export type SampleSizeInputs = Record<RateField, string> & {
  confidence: typeof confidenceLevels[number]
  power: typeof powerLevels[number]
}

// Standard normal quantiles at 1 - alpha / 2 (two-sided) and at 1 - beta.
const confidenceQuantiles = { 90: 1.6448536269514722, 95: 1.9599639845400536, 99: 2.5758293035489 }
const powerQuantiles = { 80: 0.8416212335729144, 90: 1.2815515655446004, 95: 1.6448536269514722 }

function parseRate(source: string) {
  const normalized = normalizeDecimalDigits(source.trim()).replace(/[,٫．，]/g, '.')
  if (!/^(?:\d{1,2}|\d{0,2}\.\d{1,2})$/.test(normalized)) return 0
  const [whole, fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function calculateSampleSize(input: SampleSizeInputs) {
  const baseline = parseRate(input.baseline)
  if (!baseline) return { ok: false, field: 'baseline', error: 'invalidRate' } as const
  const target = parseRate(input.target)
  if (!target) return { ok: false, field: 'target', error: 'invalidRate' } as const
  if (baseline === target) return { ok: false, field: 'target', error: 'equalRates' } as const

  const pA = baseline / 10_000
  const pB = target / 10_000
  const pooled = (pA + pB) / 2
  const pooledDeviation = Math.sqrt(2 * pooled * (1 - pooled))
  const alternativeDeviation = Math.sqrt(pA * (1 - pA) + pB * (1 - pB))
  // Subtract the integer rate units first to preserve small differences.
  const change = target - baseline
  const combined = confidenceQuantiles[input.confidence] * pooledDeviation
    + powerQuantiles[input.power] * alternativeDeviation
  const sampleSizePerGroup = Math.ceil((combined / (Math.abs(change) / 10_000)) ** 2)
  const smallestOutcomeRate = Math.min(baseline, target, 10_000 - baseline, 10_000 - target)

  return {
    ok: true,
    report: {
      method: 'two-sided-normal-approximation-equal-allocation',
      baselineRatePercent: baseline / 100,
      targetRatePercent: target / 100,
      confidenceLevelPercent: input.confidence,
      powerPercent: input.power,
      changePercentagePoints: change / 100,
      relativeChangePercent: (change * 100) / baseline,
      sampleSizePerGroup,
      totalSampleSize: sampleSizePerGroup * 2,
      lowExpectedCount: sampleSizePerGroup * smallestOutcomeRate < 10 * 10_000,
    },
  } as const
}
