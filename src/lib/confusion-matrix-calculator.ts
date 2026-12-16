import { normalizeDecimalDigits } from './decimal-digits'

export const confusionMatrixFields = ['truePositive', 'falseNegative', 'falsePositive', 'trueNegative'] as const
type CountField = (typeof confusionMatrixFields)[number]
export type ConfusionMatrixInputs = Record<CountField, string>

export interface ConfusionMatrixReport {
  counts: Record<CountField, number>
  totals: {
    actualPositive: number
    actualNegative: number
    predictedPositive: number
    predictedNegative: number
    samples: number
  }
  metrics: {
    accuracy: number
    precision: number | null
    recall: number | null
    specificity: number | null
    f1: number | null
    balancedAccuracy: number | null
  }
}

type Calculation =
  | { ok: true; report: ConfusionMatrixReport }
  | { ok: false; error: 'invalidCount'; field: CountField }
  | { ok: false; error: 'emptyMatrix' }

function ratio(numerator: number, denominator: number) {
  return denominator === 0 ? null : numerator / denominator
}

export function calculateConfusionMatrix(inputs: ConfusionMatrixInputs): Calculation {
  const counts = { truePositive: 0, falseNegative: 0, falsePositive: 0, trueNegative: 0 }
  for (const field of confusionMatrixFields) {
    const text = normalizeDecimalDigits(inputs[field].trim())
    const count = Number(text)
    if (!/^\d+$/.test(text) || count > 1_000_000_000) {
      return { ok: false, error: 'invalidCount', field }
    }
    counts[field] = count
  }

  const { truePositive: tp, falseNegative: fn, falsePositive: fp, trueNegative: tn } = counts
  const actualPositive = tp + fn
  const actualNegative = fp + tn
  const predictedPositive = tp + fp
  const predictedNegative = fn + tn
  const samples = actualPositive + actualNegative
  if (samples === 0) return { ok: false, error: 'emptyMatrix' }

  const recall = ratio(tp, actualPositive)
  const specificity = ratio(tn, actualNegative)
  return {
    ok: true,
    report: {
      counts,
      totals: { actualPositive, actualNegative, predictedPositive, predictedNegative, samples },
      metrics: {
        accuracy: (tp + tn) / samples,
        precision: ratio(tp, predictedPositive),
        recall,
        specificity,
        f1: ratio(2 * tp, actualPositive + predictedPositive),
        balancedAccuracy: recall === null || specificity === null ? null : (recall + specificity) / 2,
      },
    },
  }
}
