import { normalizeDecimalDigits } from './decimal-digits'

export const maxTrials = 1_000_000_000
export const confidenceLevels = [90, 95, 99] as const
export const countFields = ['successes', 'trials'] as const
type CountField = typeof countFields[number]
export type ConfidenceLevel = typeof confidenceLevels[number]

export type ProportionInputs = Record<CountField, string> & { confidence: ConfidenceLevel }

// Standard normal quantiles at 1 − alpha / 2 for a two-sided interval.
const quantiles: Record<ConfidenceLevel, number> = {
  90: 1.6448536269514722,
  95: 1.9599639845400536,
  99: 2.5758293035489,
}

function parseCount(source: string) {
  const digits = normalizeDecimalDigits(source.trim())
  if (!/^\d+$/.test(digits)) return undefined
  const count = Number(digits)
  return count <= maxTrials ? count : undefined
}

export function calculateProportionInterval(input: ProportionInputs) {
  const successes = parseCount(input.successes)
  if (successes === undefined) return { ok: false, field: 'successes', error: 'invalidSuccesses' } as const
  const trials = parseCount(input.trials)
  if (!trials) return { ok: false, field: 'trials', error: 'invalidTrials' } as const
  if (successes > trials) return { ok: false, field: 'successes', error: 'tooManySuccesses' } as const

  const z = quantiles[input.confidence]
  const adjustment = z ** 2 / trials
  const divisor = 1 + adjustment
  const proportion = successes / trials
  const failureProportion = (trials - successes) / trials
  const center = (proportion + adjustment / 2) / divisor
  const radius = z * Math.sqrt((proportion * failureProportion + adjustment / 4) / trials) / divisor

  return {
    ok: true,
    report: {
      method: 'wilson-score',
      successes,
      trials,
      confidenceLevelPercent: input.confidence,
      proportion,
      lowerBound: successes === 0 ? 0 : center - radius,
      upperBound: successes === trials ? 1 : center + radius,
    },
  } as const
}
