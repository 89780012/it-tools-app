import { describe, expect, it } from 'vitest'
import {
  calculateCompoundInterest,
  compoundReportToJson,
  type CompoundInputs,
} from '../compound-interest-calculator'

describe('calculateCompoundInterest', () => {
  it('calculates monthly growth and keeps a complete period schedule', () => {
    const result = calculateCompoundInterest({
      initial: '1000', contribution: '100', rate: '12', years: '1', frequency: '12',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.report.periodCount).toBe(12)
    expect(result.report.totalContributedCents).toBe(220000n)
    expect(result.report.totalInterestCents).toBe(19507n)
    expect(result.report.finalBalanceCents).toBe(239507n)
    expect(result.report.schedule).toHaveLength(12)
    expect(result.report.schedule[0]).toEqual({ period: 1, contributionCents: 10000n, interestCents: 1000n, balanceCents: 111000n })
    expect(result.report.schedule.at(-1)?.balanceCents).toBe(239507n)
  })

  it('supports zero interest and an initially empty account with deposits', () => {
    const result = calculateCompoundInterest({ initial: '0', contribution: '25.50', rate: '0', years: '2', frequency: '4' })
    expect(result).toMatchObject({ ok: true, report: { totalContributedCents: 20400n, totalInterestCents: 0n, finalBalanceCents: 20400n, periodCount: 8 } })
  })

  it.each([
    ['initial', { initial: '', contribution: '1', rate: '1', years: '1', frequency: '12' }],
    ['initial', { initial: '0', contribution: '0', rate: '1', years: '1', frequency: '12' }],
    ['contribution', { initial: '1', contribution: '-1', rate: '1', years: '1', frequency: '12' }],
    ['initial', { initial: '1000000000.01', contribution: '1', rate: '1', years: '1', frequency: '12' }],
    ['rate', { initial: '1', contribution: '1', rate: '100.0001', years: '1', frequency: '12' }],
    ['years', { initial: '1', contribution: '1', rate: '1', years: '0', frequency: '12' }],
    ['frequency', { initial: '1', contribution: '1', rate: '1', years: '1', frequency: '53' }],
  ] as const)('rejects invalid %s input', (field, input) => {
    expect(calculateCompoundInterest(input)).toEqual({ ok: false, field })
  })

  it('accepts localized decimal digits and separators', () => {
    const english: CompoundInputs = { initial: '1000.50', contribution: '25.25', rate: '6.5', years: '2', frequency: '12' }
    const arabic: CompoundInputs = { initial: '١٠٠٠٫٥٠', contribution: '٢٥٫٢٥', rate: '٦٫٥', years: '٢', frequency: '١٢' }
    expect(calculateCompoundInterest(arabic)).toEqual(calculateCompoundInterest(english))
  })

  it('rounds a half-cent up before including the first contribution', () => {
    const result = calculateCompoundInterest({ initial: '0.05', contribution: '0.05', rate: '10', years: '1', frequency: '1' })
    expect(result).toMatchObject({ ok: true, report: { totalInterestCents: 1n, finalBalanceCents: 11n } })
  })

  it('keeps exact totals at the largest supported term and frequency', () => {
    const result = calculateCompoundInterest({ initial: '1000000000', contribution: '1000000000', rate: '100', years: '100', frequency: '52' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const { finalBalanceCents, schedule, totalContributedCents, totalInterestCents } = result.report
    expect(schedule).toHaveLength(5200)
    expect(finalBalanceCents).toBe(totalContributedCents + totalInterestCents)
    expect(finalBalanceCents).toBeGreaterThan(BigInt(Number.MAX_SAFE_INTEGER))
    expect(JSON.parse(compoundReportToJson(result.report)).schedule.at(-1).period).toBe(5200)
  })

  it('exports decimal strings so the report remains JSON-safe', () => {
    const result = calculateCompoundInterest({ initial: '100', contribution: '10', rate: '5', years: '1', frequency: '1' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const report = JSON.parse(compoundReportToJson(result.report))
    expect(report).toMatchObject({ initial: '100.00', contributionPerPeriod: '10.00', annualRatePercent: '5', finalBalance: '115.00' })
    expect(report.schedule).toEqual([{ period: 1, contribution: '10.00', interest: '5.00', balance: '115.00' }])
  })
})
