import { parseCalendarDay } from './date-duration'
import { normalizeDecimalDigits } from './decimal-digits'

export const timesheetLimits = { shifts: 100, units: 10_000 } as const
export const timesheetExample = [
  '2026-12-21,09:00,17:30,30',
  '2026-12-22,08:45,16:15,45',
  '2026-12-23,22:00,05:30,30',
].join('\n')

const minutesPerDay = 1_440
const lastDay = parseCalendarDay('9999-12-31')!

type Shift = {
  line: number
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  breakMinutes: number
  netMinutes: number
}

type TimesheetIssue =
  | { code: 'empty' | 'inputLimit' | 'shiftLimit' }
  | { code: 'columns' | 'date' | 'time' | 'sameTime' | 'breakMinutes' | 'endDate'; line: number }
  | { code: 'overlap'; line: number; other: number }

type TimesheetResult =
  | { ok: false; issue: TimesheetIssue }
  | { ok: true; shifts: Shift[]; netMinutes: number; csv: string }

function invalid(issue: TimesheetIssue): TimesheetResult {
  return { ok: false, issue }
}

function clockMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined
}

export function decimalHours(minutes: number) {
  return Math.round(minutes * 100 / 60) / 100
}

export function calculateTimesheet(input: string): TimesheetResult {
  if (input.length > timesheetLimits.units) return invalid({ code: 'inputLimit' })

  const shifts: Shift[] = []
  const intervals: { line: number; start: number; end: number }[] = []
  let netMinutes = 0
  for (const [index, raw] of input.split(/\r\n|\r|\n/).entries()) {
    if (!raw.trim()) continue
    if (shifts.length === timesheetLimits.shifts) return invalid({ code: 'shiftLimit' })
    const line = index + 1
    const fields = normalizeDecimalDigits(raw).split(',').map(field => field.trim())
    if (fields.length !== 4) return invalid({ code: 'columns', line })
    const [startDate, startTime, endTime, breakText] = fields
    const day = parseCalendarDay(startDate)
    if (day === undefined) return invalid({ code: 'date', line })
    const startClock = clockMinutes(startTime)
    const endClock = clockMinutes(endTime)
    if (startClock === undefined || endClock === undefined) return invalid({ code: 'time', line })
    if (startClock === endClock) return invalid({ code: 'sameTime', line })
    const overnight = endClock < startClock
    if (overnight && day === lastDay) return invalid({ code: 'endDate', line })
    const grossMinutes = endClock - startClock + (overnight ? minutesPerDay : 0)
    const breakMinutes = Number(breakText)
    if (!/^\d+$/.test(breakText) || breakMinutes > grossMinutes) {
      return invalid({ code: 'breakMinutes', line })
    }

    const start = day * minutesPerDay + startClock
    intervals.push({ line, start, end: start + grossMinutes })
    shifts.push({
      line, startDate, startTime, endTime, breakMinutes,
      endDate: overnight ? new Date((day + 1) * 86_400_000).toISOString().slice(0, 10) : startDate,
      netMinutes: grossMinutes - breakMinutes,
    })
    netMinutes += grossMinutes - breakMinutes
  }
  if (!shifts.length) return invalid({ code: 'empty' })

  intervals.sort((a, b) => a.start - b.start)
  for (let i = 1; i < intervals.length; i++) {
    const previous = intervals[i - 1]
    const current = intervals[i]
    if (current.start < previous.end) {
      const [line, other] = [previous.line, current.line].sort((a, b) => a - b)
      return invalid({ code: 'overlap', line, other })
    }
  }

  // Every field is normalized to a date, HH:MM time or number before export.
  const csv = [
    'start_date,start_time,end_date,end_time,break_minutes,net_minutes,net_hours',
    ...shifts.map(shift => [
      shift.startDate, shift.startTime, shift.endDate, shift.endTime,
      shift.breakMinutes, shift.netMinutes, decimalHours(shift.netMinutes).toFixed(2),
    ].join(',')),
  ].join('\r\n')
  return { ok: true, shifts, netMinutes, csv }
}
