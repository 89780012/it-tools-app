import { describe, expect, it } from 'vitest'
import { breakEvenExample, calculateBreakEven, type BreakEvenInputs } from '../break-even-calculator'

function calculate(input: Partial<BreakEvenInputs>) {
  return calculateBreakEven({ ...breakEvenExample, ...input })
}

describe('break-even and target profit', () => {
  it('rounds up each threshold separately and reports the revenue and actual profit', () => {
    expect(calculate({})).toEqual({
      ok: true,
      report: {
        fixedCosts: '850.00', sellingPrice: '24.50', variableCost: '9.20', contributionPerUnit: '15.30',
        breakEven: { minimumUnits: '56', revenue: '1372.00', profit: '6.80' },
        profitTarget: {
          targetProfit: '500.00', milestone: { minimumUnits: '89', revenue: '2180.50', profit: '511.70' },
        },
      },
    })
  })

  it('uses exact decimal arithmetic at the threshold and accepts localized numbers', () => {
    expect(calculate({ fixedCosts: ' ０．９ ', sellingPrice: '٠٫٣٠', variableCost: '०,०', targetProfit: '.10' }))
      .toMatchObject({
        ok: true, report: {
          breakEven: { minimumUnits: '3', revenue: '0.90', profit: '0.00' },
          profitTarget: { milestone: { minimumUnits: '4', profit: '0.30' } },
        },
      })
  })

  it('distinguishes an omitted goal from a goal of zero', () => {
    expect(calculate({ targetProfit: ' ' })).toMatchObject({ ok: true, report: { profitTarget: null } })
    expect(calculate({ targetProfit: '0' })).toMatchObject({
      ok: true, report: { profitTarget: { targetProfit: '0.00', milestone: { minimumUnits: '56' } } },
    })
  })

  it.each([
    ['24.50', '0.00'],
    ['24.51', '-0.01'],
  ])('reports unreachable goals when unit cost is %s', (variableCost, contributionPerUnit) => {
    expect(calculate({ variableCost })).toMatchObject({
      ok: true, report: { contributionPerUnit, breakEven: null, profitTarget: { milestone: null } },
    })
    expect(calculate({ fixedCosts: '0', variableCost })).toMatchObject({
      ok: true, report: {
        breakEven: { minimumUnits: '0', revenue: '0.00', profit: '0.00' }, profitTarget: { milestone: null },
      },
    })
  })

  it('keeps a one-cent contribution and revenues above the safe integer range exact', () => {
    expect(calculate({
      fixedCosts: '999999999999.99', sellingPrice: '999999999999.99', variableCost: '999999999999.98', targetProfit: '0.01',
    })).toMatchObject({
      ok: true, report: {
        contributionPerUnit: '0.01',
        breakEven: { minimumUnits: '99999999999999', revenue: '99999999999998000000000000.01', profit: '0.00' },
        profitTarget: { milestone: { minimumUnits: '100000000000000', revenue: '99999999999999000000000000.00', profit: '0.01' } },
      },
    })
  })

  it.each([
    ['fixedCosts', '', 'amount'],
    ['fixedCosts', '-1', 'amount'],
    ['fixedCosts', '1000000000000', 'amount'],
    ['fixedCosts', '1,999', 'amount'],
    ['sellingPrice', '0,00', 'price'],
    ['sellingPrice', '2e3', 'amount'],
    ['sellingPrice', '1.', 'amount'],
    ['sellingPrice', '$24.50', 'amount'],
    ['variableCost', '', 'amount'],
    ['variableCost', '1 999,99', 'amount'],
    ['targetProfit', '.', 'amount'],
    ['targetProfit', '0.001', 'amount'],
  ] as const)('identifies the invalid field %s for input %j', (field, value, error) => {
    expect(calculate({ [field]: value })).toEqual({ ok: false, field, error })
  })
})
