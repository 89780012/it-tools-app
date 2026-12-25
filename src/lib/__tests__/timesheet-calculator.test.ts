import { describe, expect, it } from 'vitest'
import { calculateTimesheet, decimalHours, timesheetExample, timesheetLimits } from '../timesheet-calculator'

describe('calculateTimesheet', () => {
  it('preserves input order and exports exact net minutes and rounded decimal hours', () => {
    const result = calculateTimesheet(timesheetExample)
    expect(result).toMatchObject({
      ok: true,
      netMinutes: 1305,
      shifts: [
        { netMinutes: 480, breakMinutes: 30 },
        { netMinutes: 405, breakMinutes: 45 },
        { netMinutes: 420, endDate: '2026-12-24' },
      ],
      csv: [
        'start_date,start_time,end_date,end_time,break_minutes,net_minutes,net_hours',
        '2026-12-21,09:00,2026-12-21,17:30,30,480,8.00',
        '2026-12-22,08:45,2026-12-22,16:15,45,405,6.75',
        '2026-12-23,22:00,2026-12-24,05:30,30,420,7.00',
      ].join('\r\n'),
    })
  })

  it('allows adjacent and split shifts in unsorted input and advances dates across year boundaries', () => {
    const result = calculateTimesheet('2027-01-01,01:00,02:00,60\r\n\r2026-12-31,23:59,01:00,0\n2027-01-01,23:00,23:10,1')
    expect(result).toMatchObject({
      ok: true,
      netMinutes: 70,
      shifts: [
        { line: 1, netMinutes: 0 },
        { line: 3, startDate: '2026-12-31', endDate: '2027-01-01', netMinutes: 61 },
        { line: 4, netMinutes: 9 },
      ],
    })
  })

  it('uses Gregorian wall-clock minutes and accepts common localized digits', () => {
    const result = calculateTimesheet(' ٢٠٢٤-٠٢-٢٩ , ٢٣:٥٩ , ٠٠:٠١ , ० \n2026-03-08,01:30,03:30,0')
    expect(result).toMatchObject({
      ok: true,
      netMinutes: 122,
      shifts: [
        { startDate: '2024-02-29', endDate: '2024-03-01', netMinutes: 2 },
        { netMinutes: 120 },
      ],
    })
    expect(decimalHours(2)).toBe(0.03)
    expect(decimalHours(3)).toBe(0.05)
  })

  it('rejects overlaps even when the overnight shift is entered last and a blank line is present', () => {
    expect(calculateTimesheet('2026-12-22,00:00,00:30,30\n\n2026-12-21,23:00,00:01,0')).toEqual({
      ok: false, issue: { code: 'overlap', line: 1, other: 3 },
    })
    expect(calculateTimesheet('2026-12-22,00:00,00:30,0\n2026-12-22,00:00,00:30,0')).toEqual({
      ok: false, issue: { code: 'overlap', line: 1, other: 2 },
    })
  })

  it.each([
    ['2026-12-21,09:00,17:00', 'columns'],
    ['2026-02-29,09:00,17:00,0', 'date'],
    ['0000-01-01,09:00,17:00,0', 'date'],
    ['2026-12-21,9:00,17:00,0', 'time'],
    ['2026-12-21,09:00,24:00,0', 'time'],
    ['2026-12-21,09:60,17:00,0', 'time'],
    ['2026-12-21,09:00,09:00,0', 'sameTime'],
    ['2026-12-21,09:00,09:15,-5', 'breakMinutes'],
    ['2026-12-21,09:00,09:15,1.5', 'breakMinutes'],
    ['2026-12-21,09:00,09:15,1e1', 'breakMinutes'],
    ['2026-12-21,09:00,09:15,16', 'breakMinutes'],
    ['2026-12-21,09:00,09:15,', 'breakMinutes'],
    ['9999-12-31,22:00,08:00,0', 'endDate'],
  ])('rejects invalid record %s with %s', (record, code) => {
    expect(calculateTimesheet(`\n${record}`)).toEqual({ ok: false, issue: { code, line: 2 } })
  })

  it('enforces both independent limits and skips blank lines', () => {
    const one = '0001-01-01,00:00,00:01,0'
    expect(calculateTimesheet(one.padEnd(timesheetLimits.units))).toMatchObject({ ok: true, netMinutes: 1 })
    expect(calculateTimesheet(one.padEnd(timesheetLimits.units + 1))).toEqual({ ok: false, issue: { code: 'inputLimit' } })
    const many = Array.from({ length: timesheetLimits.shifts }, (_, minute) => {
      const clock = (value: number) => `0${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
      return `2026-12-21,${clock(minute)},${clock(minute + 1)},0`
    }).join('\n\n')
    expect(calculateTimesheet(many)).toMatchObject({ ok: true, netMinutes: timesheetLimits.shifts })
    expect(calculateTimesheet(`${many}\n${one}`)).toEqual({ ok: false, issue: { code: 'shiftLimit' } })
    expect(calculateTimesheet(' \r\n\n')).toEqual({ ok: false, issue: { code: 'empty' } })
  })
})
