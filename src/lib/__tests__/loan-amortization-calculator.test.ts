import { describe, expect, it } from 'vitest'
import { calculateLoanAmortization, loanExample, loanScheduleToCsv, type LoanInputs } from '../loan-amortization-calculator'

function repay(input: LoanInputs) {
  const result = calculateLoanAmortization(input)
  if (!result.ok) throw new Error(`Unexpected invalid field ${result.field}`)
  return result
}

describe('calculateLoanAmortization', () => {
  it('matches a separately calculated fixed-rate schedule and adjusts the last installment', () => {
    const result = repay(loanExample)
    expect(result).toMatchObject({ payment: 53_185n, totalInterest: 76_437n, totalPaid: 1_276_437n })
    expect(result.schedule).toHaveLength(24)
    expect(result.schedule[0]).toEqual({ month: 1, payment: 53_185n, principal: 47_185n, interest: 6_000n, balance: 1_152_815n })
    expect(result.schedule[12]).toEqual({ month: 13, payment: 53_185n, principal: 50_095n, interest: 3_090n, balance: 567_853n })
    expect(result.schedule.at(-1)).toEqual({ month: 24, payment: 53_182n, principal: 52_917n, interest: 265n, balance: 0n })
    const csv = loanScheduleToCsv(result.schedule).split('\n')
    expect(csv).toHaveLength(25)
    expect(csv[0]).toBe('month,payment,principal,interest,balance')
    expect(csv.at(-1)).toBe('24,531.82,529.17,2.65,0.00')
  })

  it('rounds half-cent interest up and accepts localized numbers', () => {
    const result = repay({ principal: ' ١٫٠٠ ', annualRate: '६,००००', term: '１' })
    expect(result.schedule).toEqual([{ month: 1, payment: 101n, principal: 100n, interest: 1n, balance: 0n }])
  })

  it('divides a zero-rate balance into cents and closes tiny balances early', () => {
    const result = repay({ principal: '100', annualRate: '0', term: '3' })
    expect(result.schedule.map(row => row.payment)).toEqual([3334n, 3334n, 3332n])
    expect(result.totalInterest).toBe(0n)
    expect(result.totalPaid).toBe(10000n)
    expect(repay({ principal: '.01', annualRate: '0', term: '600' }).schedule)
      .toEqual([{ month: 1, payment: 1n, principal: 1n, interest: 0n, balance: 0n }])
  })

  it('keeps every installment consistent at the upper bounds and verifies payment minimality', () => {
    const principal = 99_999_999_999n
    const result = repay({ principal: '999999999.99', annualRate: '100', term: '600' })
    expect(result.schedule.length).toBeLessThanOrEqual(600)
    expect(result.schedule.at(-1)?.balance).toBe(0n)
    let previous = principal
    let smallerPaymentBalance = principal
    let paid = 0n
    for (const row of result.schedule) {
      expect(row.payment).toBeLessThanOrEqual(result.payment)
      expect(row.principal).toBeGreaterThan(0n)
      expect(row.principal + row.interest).toBe(row.payment)
      expect(previous - row.principal).toBe(row.balance)
      previous = row.balance
      paid += row.payment
    }
    // At 100% annually, monthly interest is the opening balance divided by 12.
    for (let month = 0; month < 600; month++) {
      smallerPaymentBalance += (smallerPaymentBalance + 6n) / 12n - (result.payment - 1n)
    }
    expect(smallerPaymentBalance).toBeGreaterThan(0n)
    expect(paid).toBe(result.totalPaid)
    expect(paid - principal).toBe(result.totalInterest)
    expect(repay({ principal: '999999999.99', annualRate: '0', term: '600' }).schedule).toHaveLength(600)
  })

  it.each([
    ['principal', ''], ['principal', '0'], ['principal', '-1'], ['principal', '1000000000'],
    ['principal', '1.005'], ['principal', '1,200.00'], ['principal', '1e3'], ['principal', '$100'],
    ['annualRate', ''], ['annualRate', '-0.1'], ['annualRate', '100.0001'], ['annualRate', '0.00001'],
    ['annualRate', '6%'], ['term', '0'], ['term', '601'], ['term', '12.5'], ['term', '1e2'],
  ] as const)('rejects invalid %s input %j', (field, invalid) => {
    expect(calculateLoanAmortization({ ...loanExample, [field]: invalid })).toEqual({ ok: false, field })
  })
})
