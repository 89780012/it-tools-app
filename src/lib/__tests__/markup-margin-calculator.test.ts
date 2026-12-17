import { describe, expect, it } from 'vitest'
import {
  calculateMarkupMargin,
  markupMarginExample,
  type MarkupMarginInputs,
} from '../markup-margin-calculator'

function calculate(overrides: Partial<MarkupMarginInputs>) {
  return calculateMarkupMargin({ ...markupMarginExample, ...overrides })
}

describe('markup and gross margin pricing', () => {
  it('calculates a selling price from a cost markup and reports both rates', () => {
    expect(calculate({})).toEqual({
      ok: true,
      report: {
        method: 'price-from-cost', pricingBasis: 'markup', cost: '80.00', targetPercent: '25',
        sellingPrice: '100.00', grossProfit: '20.00', markupPercent: '25', grossMarginPercent: '20',
      },
    })
  })

  it('works backward from a target gross margin of the sale price', () => {
    expect(calculate({ basis: 'margin', targetPercent: '25' })).toEqual({
      ok: true,
      report: {
        method: 'price-from-cost', pricingBasis: 'margin', cost: '80.00', targetPercent: '25',
        sellingPrice: '106.67', grossProfit: '26.67', markupPercent: '33.34', grossMarginPercent: '25',
      },
    })
  })

  it('rounds the selling price to cents before calculating the displayed achieved rates', () => {
    expect(calculate({ cost: '0.01', targetPercent: '50' })).toMatchObject({
      ok: true,
      report: { sellingPrice: '0.02', grossProfit: '0.01', markupPercent: '100', grossMarginPercent: '50' },
    })
    expect(calculate({ cost: '0.01', targetPercent: '50', basis: 'margin' })).toMatchObject({
      ok: true,
      report: { sellingPrice: '0.02', grossProfit: '0.01', markupPercent: '100', grossMarginPercent: '50' },
    })
  })

  it('accepts localized decimal digits and separators', () => {
    expect(calculate({ cost: ' ٨٠٫٠٠ ', targetPercent: '٢٥,٥٠' })).toMatchObject({
      ok: true,
      report: { cost: '80.00', targetPercent: '25.5', sellingPrice: '100.40', grossProfit: '20.40' },
    })
  })

  it('allows a zero rate and handles a target margin just below 100 percent', () => {
    expect(calculate({ targetPercent: '0' })).toMatchObject({
      ok: true, report: { sellingPrice: '80.00', grossProfit: '0.00', markupPercent: '0', grossMarginPercent: '0' },
    })
    expect(calculate({ cost: '1', basis: 'margin', targetPercent: '99.99' })).toMatchObject({
      ok: true, report: { sellingPrice: '10000.00', grossProfit: '9999.00', grossMarginPercent: '99.99' },
    })
  })

  it('accepts the largest supported cost and markup without losing decimal output', () => {
    expect(calculate({ cost: '999999999999.99', targetPercent: '99999.99' })).toMatchObject({
      ok: true,
      report: { sellingPrice: '1000999899999989.99', grossProfit: '999999899999990.00', markupPercent: '99999.99' },
    })
  })

  it.each([
    ['cost', '', 'invalidAmount'],
    ['cost', '0', 'positiveAmount'],
    ['cost', '-1', 'invalidAmount'],
    ['cost', '1000000000000', 'invalidAmount'],
    ['cost', '1,000', 'invalidAmount'],
    ['cost', '2e3', 'invalidAmount'],
    ['targetPercent', '', 'invalidPercent'],
    ['targetPercent', '-1', 'invalidPercent'],
    ['targetPercent', '1.001', 'invalidPercent'],
    ['targetPercent', '100000', 'invalidPercent'],
  ] as const)('rejects invalid %s input %j', (field, value, error) => {
    expect(calculate({ [field]: value })).toEqual({ ok: false, field, error })
  })

  it.each(['100', '100.01', '99999.99'])(
    'requires a target gross margin below 100 percent, received %s', value => {
      expect(calculate({ basis: 'margin', targetPercent: value })).toEqual({
        ok: false, field: 'targetPercent', error: 'marginBelowHundred',
      })
    },
  )
})
