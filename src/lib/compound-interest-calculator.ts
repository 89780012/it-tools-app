import { normalizeDecimalDigits } from './decimal-digits'

export const compoundFields = ['initial', 'contribution', 'rate', 'years', 'frequency'] as const
export type CompoundInputs = Record<typeof compoundFields[number], string>

export const compoundExample: CompoundInputs = {
  initial: '10000',
  contribution: '250',
  rate: '6',
  years: '10',
  frequency: '12',
}

const amountPattern = /^(?:\d{1,10}|\d{0,10}\.\d{1,2})$/
const ratePattern = /^(?:\d{1,3}|\d{0,3}\.\d{1,4})$/
const integerPattern = /^\d{1,3}$/
const centsPerUnit = 100n
const rateScale = 10_000n // annual percentage points, four decimal places
const maxAmountCents = 100_000_000_000n

function parseDecimal(source: string, pattern: RegExp, places: number) {
  const trimmed = source.trim()
  if (trimmed.length > 13) return undefined
  const normalized = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  if (!pattern.test(normalized)) return undefined
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt((whole || '0') + fraction.padEnd(places, '0'))
}

function parseInteger(source: string, min: number, max: number) {
  const normalized = normalizeDecimalDigits(source.trim())
  if (!integerPattern.test(normalized)) return undefined
  const value = Number(normalized)
  return value >= min && value <= max ? value : undefined
}

export type CompoundScheduleRow = {
  period: number
  contributionCents: bigint
  interestCents: bigint
  balanceCents: bigint
}

export type CompoundReport = {
  initialCents: bigint
  contributionCents: bigint
  annualRateUnits: bigint
  years: number
  periodsPerYear: number
  periodCount: number
  totalContributedCents: bigint
  totalInterestCents: bigint
  finalBalanceCents: bigint
  schedule: CompoundScheduleRow[]
}

export function calculateCompoundInterest(input: CompoundInputs) {
  const initialCents = parseDecimal(input.initial, amountPattern, 2)
  if (initialCents === undefined || initialCents > maxAmountCents) return { ok: false, field: 'initial' } as const
  const contributionCents = parseDecimal(input.contribution, amountPattern, 2)
  if (contributionCents === undefined || contributionCents > maxAmountCents) return { ok: false, field: 'contribution' } as const
  if (initialCents === 0n && contributionCents === 0n) return { ok: false, field: 'initial' } as const
  const annualRateUnits = parseDecimal(input.rate, ratePattern, 4)
  if (annualRateUnits === undefined || annualRateUnits > 100n * rateScale) return { ok: false, field: 'rate' } as const
  const years = parseInteger(input.years, 1, 100)
  if (years === undefined) return { ok: false, field: 'years' } as const
  const periodsPerYear = parseInteger(input.frequency, 1, 52)
  if (periodsPerYear === undefined) return { ok: false, field: 'frequency' } as const

  const periodCount = years * periodsPerYear
  const rateDenominator = 100n * rateScale * BigInt(periodsPerYear)
  let balanceCents = initialCents
  let totalInterestCents = 0n
  const schedule: CompoundScheduleRow[] = []
  for (let period = 1; period <= periodCount; period++) {
    // Round half up to cents before adding the end-of-period contribution.
    const interestCents = (balanceCents * annualRateUnits + rateDenominator / 2n) / rateDenominator
    balanceCents += interestCents + contributionCents
    totalInterestCents += interestCents
    schedule.push({ period, contributionCents, interestCents, balanceCents })
  }

  return {
    ok: true,
    report: {
      initialCents,
      contributionCents,
      annualRateUnits,
      years,
      periodsPerYear,
      periodCount,
      totalContributedCents: initialCents + contributionCents * BigInt(periodCount),
      totalInterestCents,
      finalBalanceCents: balanceCents,
      schedule,
    } satisfies CompoundReport,
  } as const
}

export function compoundReportToJson(report: CompoundReport) {
  return JSON.stringify({
    initial: centsToDecimal(report.initialCents),
    contributionPerPeriod: centsToDecimal(report.contributionCents),
    annualRatePercent: unitsToDecimal(report.annualRateUnits),
    years: report.years,
    periodsPerYear: report.periodsPerYear,
    periodCount: report.periodCount,
    totalContributed: centsToDecimal(report.totalContributedCents),
    totalInterest: centsToDecimal(report.totalInterestCents),
    finalBalance: centsToDecimal(report.finalBalanceCents),
    schedule: report.schedule.map(row => ({
      period: row.period,
      contribution: centsToDecimal(row.contributionCents),
      interest: centsToDecimal(row.interestCents),
      balance: centsToDecimal(row.balanceCents),
    })),
  }, null, 2)
}

function centsToDecimal(value: bigint) {
  return `${value / centsPerUnit}.${(value % centsPerUnit).toString().padStart(2, '0')}`
}

function unitsToDecimal(value: bigint) {
  const whole = value / rateScale
  const fraction = (value % rateScale).toString().padStart(4, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}
