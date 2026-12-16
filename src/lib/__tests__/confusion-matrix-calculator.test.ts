import { describe, expect, it } from 'vitest'
import { calculateConfusionMatrix, type ConfusionMatrixInputs } from '../confusion-matrix-calculator'

const example: ConfusionMatrixInputs = {
  truePositive: '42', falseNegative: '8', falsePositive: '18', trueNegative: '132',
}
const zero: ConfusionMatrixInputs = {
  truePositive: '0', falseNegative: '0', falsePositive: '0', trueNegative: '0',
}

describe('binary confusion matrix', () => {
  it('keeps actual and predicted totals distinct and computes all six metrics', () => {
    expect(calculateConfusionMatrix(example)).toEqual({
      ok: true,
      report: {
        counts: { truePositive: 42, falseNegative: 8, falsePositive: 18, trueNegative: 132 },
        totals: { actualPositive: 50, actualNegative: 150, predictedPositive: 60, predictedNegative: 140, samples: 200 },
        metrics: { accuracy: 0.87, precision: 0.7, recall: 0.84, specificity: 0.88, f1: 84 / 110, balancedAccuracy: 0.86 },
      },
    })
  })

  it('normalizes Arabic, Persian, Devanagari and fullwidth digits', () => {
    expect(calculateConfusionMatrix({
      truePositive: ' ٤٢ ', falseNegative: '۸', falsePositive: '१८', trueNegative: '１３２',
    })).toEqual(calculateConfusionMatrix(example))
  })

  it('gives F1 a zero value for missed positives even when precision is undefined', () => {
    expect(calculateConfusionMatrix({ ...zero, falseNegative: '3', trueNegative: '9' })).toMatchObject({
      ok: true,
      report: { metrics: { accuracy: 0.75, precision: null, recall: 0, specificity: 1, f1: 0, balancedAccuracy: 0.5 } },
    })
  })

  it('keeps undefined positive and balanced metrics distinct from a perfect negative-class result', () => {
    expect(calculateConfusionMatrix({ ...zero, trueNegative: '1' })).toMatchObject({
      ok: true,
      report: { metrics: { accuracy: 1, precision: null, recall: null, specificity: 1, f1: null, balancedAccuracy: null } },
    })
  })

  it('leaves specificity and balanced accuracy undefined with no actual negatives', () => {
    expect(calculateConfusionMatrix({ ...zero, truePositive: '1' })).toMatchObject({
      ok: true,
      report: { metrics: { accuracy: 1, precision: 1, recall: 1, specificity: null, f1: 1, balancedAccuracy: null } },
    })
  })

  it('accepts one billion per cell without truncating totals or products', () => {
    const maximum = '1000000000'
    expect(calculateConfusionMatrix({
      truePositive: maximum, falseNegative: maximum, falsePositive: maximum, trueNegative: maximum,
    })).toMatchObject({
      ok: true,
      report: {
        totals: { actualPositive: 2e9, actualNegative: 2e9, predictedPositive: 2e9, predictedNegative: 2e9, samples: 4e9 },
        metrics: { accuracy: 0.5, precision: 0.5, recall: 0.5, specificity: 0.5, f1: 0.5, balancedAccuracy: 0.5 },
      },
    })
  })

  it('rejects an all-zero matrix instead of presenting model metrics for no samples', () => {
    expect(calculateConfusionMatrix(zero)).toEqual({ ok: false, error: 'emptyMatrix' })
  })

  it.each(['', '  ', '-1', '0.5', '1e3', '1,000', '1 000', '1000000001', 'NaN'])(
    'identifies the invalid count field for %j', value => {
      expect(calculateConfusionMatrix({ ...example, falsePositive: value })).toEqual({
        ok: false, error: 'invalidCount', field: 'falsePositive',
      })
    },
  )
})
