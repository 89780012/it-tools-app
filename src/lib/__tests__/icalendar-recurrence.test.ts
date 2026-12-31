import { describe, expect, it } from 'vitest'
import { previewRecurrence, recurrenceExample } from '../icalendar-recurrence'

const preview = (start: string, rule: string, limit = '20') => previewRecurrence({ start, rule, limit })

describe('iCalendar date recurrence preview', () => {
  it('expands the last day of each month and counts DTSTART as the first occurrence', () => {
    expect(previewRecurrence(recurrenceExample)).toEqual({
      ok: true,
      dates: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30'],
      end: 'rule',
    })
  })

  it('increments Gregorian dates by the daily interval and includes UNTIL when it matches', () => {
    expect(preview('2024-02-27', ' rrule:until=20240302;freq=daily;interval=2 ', '3')).toEqual({
      ok: true, dates: ['2024-02-27', '2024-02-29', '2024-03-02'], end: 'rule',
    })
    expect(preview('2024-02-27', 'FREQ=DAILY;INTERVAL=2;UNTIL=20240301')).toMatchObject({
      dates: ['2024-02-27', '2024-02-29'], end: 'rule',
    })
  })

  it('anchors weekly intervals on WKST and omits matching weekdays before DTSTART', () => {
    // The dates follow RFC 5545's WKST example.
    const rule = 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=SU,TU'
    expect(preview('1997-08-05', rule)).toMatchObject({
      dates: ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24'],
    })
    expect(preview('1997-08-05', `${rule};WKST=SU`)).toMatchObject({
      dates: ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31'],
    })
    expect(preview('2026-01-01', 'FREQ=WEEKLY;COUNT=2')).toMatchObject({
      dates: ['2026-01-01', '2026-01-08'],
    })
  })

  it('skips missing month days and combines signed month days in order without duplication', () => {
    expect(preview('2024-01-31', 'FREQ=MONTHLY;COUNT=4')).toMatchObject({
      dates: ['2024-01-31', '2024-03-31', '2024-05-31', '2024-07-31'],
    })
    expect(preview('2024-01-31', 'FREQ=MONTHLY;BYMONTHDAY=-1,+1,31;COUNT=5')).toMatchObject({
      dates: ['2024-01-31', '2024-02-01', '2024-02-29', '2024-03-01', '2024-03-31'],
    })
  })

  it('skips non-leap years and the year 1900 for a yearly February 29 rule', () => {
    expect(preview('1896-02-29', 'FREQ=YEARLY;COUNT=3')).toMatchObject({
      dates: ['1896-02-29', '1904-02-29', '1908-02-29'],
    })
  })

  it('respects the preview limit and bookends of the supported calendar', () => {
    expect(preview('0001-01-01', 'FREQ=WEEKLY;BYDAY=MO,SU', '2')).toEqual({
      ok: true, dates: ['0001-01-01', '0001-01-07'], end: 'preview',
    })
    expect(preview('9999-12-30', 'FREQ=DAILY;COUNT=3', '2')).toEqual({
      ok: true, dates: ['9999-12-30', '9999-12-31'], end: 'calendar',
    })
    const result = preview('2026-01-01', 'FREQ=DAILY;COUNT=101', '100')
    expect(result).toMatchObject({ ok: true, end: 'preview' })
    if (result.ok) {
      expect(result.dates).toHaveLength(100)
      expect(result.dates.at(-1)).toBe('2026-04-10')
    }
  })

  it('rejects invalid dates and preview limits', () => {
    expect(preview('0000-01-01', 'FREQ=DAILY')).toEqual({ ok: false, field: 'start', error: 'date' })
    expect(preview('2026-02-29', 'FREQ=DAILY')).toEqual({ ok: false, field: 'start', error: 'date' })
    for (const limit of ['0', '101', '1e2', '3.5', '']) {
      expect(preview('2026-01-01', 'FREQ=DAILY', limit)).toEqual({ ok: false, field: 'limit', error: 'limit' })
    }
  })

  it.each([
    ['', 'syntax'],
    ['COUNT=1', 'syntax'],
    ['FREQ=DAILY;FREQ=WEEKLY', 'syntax'],
    ['FREQ=DAILY;', 'syntax'],
    ['FREQ=DAILY;COUNT=' + '1'.repeat(520), 'syntax'],
    ['FREQ=HOURLY', 'unsupported'],
    ['FREQ=YEARLY;BYMONTH=1', 'unsupported'],
    ['FREQ=MONTHLY;BYDAY=1TH', 'unsupported'],
    ['FREQ=WEEKLY;BYDAY=1TH', 'weekdays'],
    ['FREQ=MONTHLY;BYMONTHDAY=-32', 'monthDays'],
    ['FREQ=MONTHLY;BYMONTHDAY=0', 'monthDays'],
    ['FREQ=WEEKLY;WKST=XX', 'weekdays'],
    ['FREQ=DAILY;INTERVAL=0', 'value'],
    ['FREQ=DAILY;COUNT=2147483648', 'value'],
    ['FREQ=DAILY;UNTIL=20260229', 'value'],
    ['FREQ=DAILY;UNTIL=20260101T000000Z', 'value'],
    ['FREQ=DAILY;COUNT=2;UNTIL=20260103', 'endConflict'],
    ['FREQ=DAILY;UNTIL=20251231', 'beforeStart'],
    ['FREQ=WEEKLY;BYDAY=FR', 'startMismatch'],
    ['FREQ=MONTHLY;BYMONTHDAY=-1', 'startMismatch'],
  ])('rejects %s with a field-specific error', (rule, error) => {
    expect(preview('2026-01-01', rule)).toEqual({ ok: false, field: 'rule', error })
  })
})
