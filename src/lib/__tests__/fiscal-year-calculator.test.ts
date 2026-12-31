import { describe, expect, it } from 'vitest'
import { parseCalendarDay } from '../date-duration'
import { calculateFiscalYear, fiscalYearExample } from '../fiscal-year-calculator'

describe('calculateFiscalYear', () => {
  it('places February in the fourth quarter of an April-start fiscal year', () => {
    expect(calculateFiscalYear(fiscalYearExample.date, fiscalYearExample.startMonth)).toEqual({
      ok: true,
      report: {
        date: '2027-02-15',
        startMonth: 4,
        startYear: 2026,
        endYear: 2027,
        fiscalMonth: 11,
        fiscalQuarter: 4,
        fiscalYearStart: '2026-04-01',
        fiscalYearEnd: '2027-03-31',
        quarters: [
          { quarter: 1, start: '2026-04-01', end: '2026-06-30' },
          { quarter: 2, start: '2026-07-01', end: '2026-09-30' },
          { quarter: 3, start: '2026-10-01', end: '2026-12-31' },
          { quarter: 4, start: '2027-01-01', end: '2027-03-31' },
        ],
      },
    })
  })

  it.each(['', '2024-2-29', '1900-02-29', '2026-04-31', '0000-01-01', '10000-12-31', '2026-06-30T00:00Z'])(
    'rejects an invalid calendar date (%j)',
    value => expect(calculateFiscalYear(value, 1)).toEqual({ ok: false, error: 'invalidDate' }),
  )

  it.each([0, 13, 2.1, Infinity, NaN])('rejects an invalid start month (%s)', month => {
    expect(calculateFiscalYear('2026-07-01', month)).toEqual({ ok: false, error: 'invalidMonth' })
  })

  it('uses inclusive boundaries and includes leap days according to Gregorian century rules', () => {
    expect(calculateFiscalYear(' 2000-02-29 ', 12)).toMatchObject({
      ok: true,
      report: {
        date: '2000-02-29', fiscalMonth: 3, fiscalQuarter: 1,
        quarters: [{ quarter: 1, start: '1999-12-01', end: '2000-02-29' }, expect.anything(),
          expect.anything(), expect.anything()],
      },
    })
    expect(calculateFiscalYear('2000-03-01', 12)).toMatchObject({
      ok: true, report: { fiscalMonth: 4, fiscalQuarter: 2 },
    })
    expect(calculateFiscalYear('1900-02-28', 12)).toMatchObject({
      ok: true, report: { fiscalMonth: 3, fiscalQuarter: 1 },
    })
  })

  it('supports low and high years when the whole fiscal year fits in the four-digit range', () => {
    expect(calculateFiscalYear('0001-01-01', 1)).toMatchObject({
      ok: true, report: { startYear: 1, endYear: 1, fiscalYearStart: '0001-01-01', fiscalYearEnd: '0001-12-31' },
    })
    expect(calculateFiscalYear('0001-02-01', 2)).toMatchObject({
      ok: true, report: { fiscalYearStart: '0001-02-01', fiscalYearEnd: '0002-01-31' },
    })
    expect(calculateFiscalYear('0099-12-01', 12)).toMatchObject({
      ok: true, report: { fiscalYearStart: '0099-12-01', fiscalYearEnd: '0100-11-30' },
    })
    expect(calculateFiscalYear('9999-12-31', 1)).toMatchObject({
      ok: true, report: { fiscalYearStart: '9999-01-01', fiscalYearEnd: '9999-12-31' },
    })
    expect(calculateFiscalYear('9999-01-31', 2)).toMatchObject({
      ok: true, report: { fiscalYearStart: '9998-02-01', fiscalYearEnd: '9999-01-31', fiscalQuarter: 4 },
    })
    expect(calculateFiscalYear('0001-01-31', 2)).toEqual({ ok: false, error: 'outsideRange' })
    expect(calculateFiscalYear('9999-02-01', 2)).toEqual({ ok: false, error: 'outsideRange' })
  })

  it('partitions the fiscal year into adjacent quarters for all 12 start months', () => {
    for (let startMonth = 1; startMonth <= 12; startMonth++) {
      const result = calculateFiscalYear('2024-12-15', startMonth)
      if (!result.ok) throw new Error(result.error)
      const { quarters, fiscalYearStart, fiscalYearEnd } = result.report
      const start = parseCalendarDay(fiscalYearStart)!
      const end = parseCalendarDay(fiscalYearEnd)!
      expect(end - start + 1).toBe(startMonth <= 2 ? 366 : 365)
      expect(fiscalYearStart).toBe(`2024-${String(startMonth).padStart(2, '0')}-01`)
      let previousEnd = start - 1
      for (const { quarter, start: first, end: last } of quarters) {
        expect(parseCalendarDay(first)).toBe(previousEnd + 1)
        previousEnd = parseCalendarDay(last)!
        expect(calculateFiscalYear(first, startMonth)).toMatchObject({
          ok: true, report: { fiscalQuarter: quarter, fiscalMonth: (quarter - 1) * 3 + 1 },
        })
        expect(calculateFiscalYear(last, startMonth)).toMatchObject({
          ok: true, report: { fiscalQuarter: quarter, fiscalMonth: quarter * 3 },
        })
      }
      expect(previousEnd).toBe(end)
    }
  })
})
