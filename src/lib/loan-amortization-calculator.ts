import { normalizeDecimalDigits } from './decimal-digits'

export const loanFields = ['principal', 'annualRate', 'term'] as const
export type LoanInputs = Record<typeof loanFields[number], string>

export const loanExample: LoanInputs = { principal: '12000', annualRate: '6', term: '24' }

const principalPattern = /^(?:\d{1,9}|\d{0,9}\.\d{1,2})$/
const ratePattern = /^(?:\d{1,3}|\d{0,3}\.\d{1,4})$/
// The annual percent is scaled by 10,000. Divide by that scale, 100 and 12 for the monthly rate.
const monthlyRateDenominator = 12_000_000n

function readDecimal(source: string, pattern: RegExp, places: number) {
  const trimmed = source.trim()
  if (trimmed.length > 12) return undefined
  const value = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  if (!pattern.test(value)) return undefined
  const [whole, fraction = ''] = value.split('.')
  return BigInt((whole || '0') + fraction.padEnd(places, '0'))
}

type ScheduleRow = {
  month: number
  payment: bigint
  principal: bigint
  interest: bigint
  balance: bigint
}

export function calculateLoanAmortization(input: LoanInputs) {
  const principal = readDecimal(input.principal, principalPattern, 2)
  if (principal === undefined || principal === 0n) return { ok: false, field: 'principal' } as const
  const annualRate = readDecimal(input.annualRate, ratePattern, 4)
  if (annualRate === undefined || annualRate > 1_000_000n) return { ok: false, field: 'annualRate' } as const
  const trimmedTerm = input.term.trim()
  if (trimmedTerm.length > 3) return { ok: false, field: 'term' } as const
  const termText = normalizeDecimalDigits(trimmedTerm)
  const term = Number(termText)
  if (!/^\d{1,3}$/.test(termText) || term < 1 || term > 600) return { ok: false, field: 'term' } as const

  const monthlyInterest = (balance: bigint) =>
    (balance * annualRate + monthlyRateDenominator / 2n) / monthlyRateDenominator

  const canRepay = (payment: bigint) => {
    let balance = principal
    for (let month = 0; month < term; month++) {
      const principalPaid = payment - monthlyInterest(balance)
      if (principalPaid <= 0n) return false
      balance -= principalPaid
      if (balance <= 0n) return true
    }
    return false
  }

  // A higher fixed payment cannot leave a higher balance. Search in cents to
  // account for interest rounding on each installment, including the last.
  let low = 1n
  let high = principal + monthlyInterest(principal)
  while (low < high) {
    const candidate = (low + high) / 2n
    if (canRepay(candidate)) high = candidate
    else low = candidate + 1n
  }

  const payment = low
  let balance = principal
  let totalInterest = 0n
  const schedule: ScheduleRow[] = []
  for (let month = 1; month <= term && balance > 0n; month++) {
    const interest = monthlyInterest(balance)
    const principalPaid = payment - interest < balance ? payment - interest : balance
    balance -= principalPaid
    totalInterest += interest
    schedule.push({ month, payment: principalPaid + interest, principal: principalPaid, interest, balance })
  }

  return { ok: true, payment, totalInterest, totalPaid: principal + totalInterest, schedule } as const
}

function csvAmount(cents: bigint) {
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`
}

export function loanScheduleToCsv(schedule: readonly ScheduleRow[]) {
  return [
    'month,payment,principal,interest,balance',
    ...schedule.map(({ month, payment, principal, interest, balance }) =>
      [month, ...[payment, principal, interest, balance].map(csvAmount)].join(','),
    ),
  ].join('\n')
}
