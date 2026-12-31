import { parseCalendarDay } from './date-duration'

export const fiscalYearExample = { date: '2027-02-15', startMonth: 4 }

function monthBoundary(year: number, month: number, day: number) {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date.toISOString().slice(0, 10)
}

export function calculateFiscalYear(input: string, startMonth: number) {
  const date = input.trim()
  if (parseCalendarDay(date) === undefined) return { ok: false, error: 'invalidDate' } as const
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) {
    return { ok: false, error: 'invalidMonth' } as const
  }

  const [year, month] = date.split('-').map(Number)
  const startYear = month < startMonth ? year - 1 : year
  const endYear = startMonth === 1 ? startYear : startYear + 1
  if (startYear < 1 || endYear > 9999) return { ok: false, error: 'outsideRange' } as const

  const fiscalMonth = ((month - startMonth + 12) % 12) + 1
  const fiscalQuarter = Math.ceil(fiscalMonth / 3)
  const quarters = [1, 2, 3, 4].map(quarter => {
    const firstMonth = startMonth + (quarter - 1) * 3
    return {
      quarter,
      start: monthBoundary(startYear, firstMonth, 1),
      // Day zero of the following month is the last day of this quarter.
      end: monthBoundary(startYear, firstMonth + 3, 0),
    }
  })

  return {
    ok: true,
    report: {
      date, startMonth, startYear, endYear, fiscalQuarter, fiscalMonth,
      fiscalYearStart: quarters[0].start,
      fiscalYearEnd: quarters[3].end,
      quarters,
    },
  } as const
}
