import { parseCalendarDay } from './date-duration'

const weekdays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const frequencies = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']
const ruleParts = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'WKST'])
const millisecondsPerDay = 86_400_000
const lastDay = parseCalendarDay('9999-12-31')!

export const recurrenceExample = {
  start: '2026-01-31',
  rule: 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=6',
  limit: '20',
}

export type RecurrenceInput = typeof recurrenceExample
type RuleError = 'syntax' | 'unsupported' | 'value' | 'weekdays' | 'monthDays' | 'endConflict' | 'beforeStart' | 'startMismatch'
export type RecurrenceResult =
  | { ok: true; dates: string[]; end: 'rule' | 'preview' | 'calendar' }
  | ({ ok: false } & (
    | { field: 'start'; error: 'date' }
    | { field: 'limit'; error: 'limit' }
    | { field: 'rule'; error: RuleError }
  ))

function parseRule(source: string) {
  if (source.length > 512) return { error: 'syntax' } as const
  const parts = new Map<string, string>()
  for (const part of source.trim().replace(/^RRULE:/i, '').split(';')) {
    const match = /^([a-z]+)=([a-z0-9,+-]+)$/i.exec(part)
    if (!match) return { error: 'syntax' } as const
    const key = match[1].toUpperCase()
    if (!ruleParts.has(key)) return { error: 'unsupported' } as const
    if (parts.has(key)) return { error: 'syntax' } as const
    parts.set(key, match[2].toUpperCase())
  }

  const frequency = parts.get('FREQ')
  if (!frequency) return { error: 'syntax' } as const
  if (!frequencies.includes(frequency)) return { error: 'unsupported' } as const
  if ((frequency !== 'WEEKLY' && (parts.has('BYDAY') || parts.has('WKST'))) ||
      (frequency !== 'MONTHLY' && parts.has('BYMONTHDAY'))) return { error: 'unsupported' } as const
  if (parts.has('COUNT') && parts.has('UNTIL')) return { error: 'endConflict' } as const

  const interval = positiveInteger(parts.get('INTERVAL') ?? '1', 2_147_483_647)
  const countText = parts.get('COUNT')
  const count = countText === undefined ? Infinity : positiveInteger(countText, 2_147_483_647)
  const untilText = parts.get('UNTIL')
  if (untilText !== undefined && !/^\d{8}$/.test(untilText)) return { error: 'value' } as const
  const until = untilText === undefined ? lastDay : parseCalendarDay(untilText.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'))
  if (!interval || !count || until === undefined) return { error: 'value' } as const

  const byDay = parts.get('BYDAY')?.split(',').map(day => weekdays.indexOf(day))
  const weekStart = weekdays.indexOf(parts.get('WKST') ?? 'MO')
  if (byDay?.includes(-1) || weekStart === -1) return { error: 'weekdays' } as const

  const monthDayText = parts.get('BYMONTHDAY')?.split(',')
  const byMonthDay = monthDayText?.map(Number)
  if (monthDayText?.some(day => !/^[+-]?\d{1,2}$/.test(day) || Number(day) === 0 || Math.abs(Number(day)) > 31)) {
    return { error: 'monthDays' } as const
  }

  return { rule: { frequency, interval, count, until, byDay, weekStart, byMonthDay, hasUntil: untilText !== undefined } } as const
}

type Rule = NonNullable<ReturnType<typeof parseRule>['rule']>

function positiveInteger(value: string, max: number) {
  const number = Number(value)
  return /^\d+$/.test(value) && number >= 1 && number <= max ? number : undefined
}

const dayOfWeek = (day: number) => ((day + 3) % 7 + 7) % 7
const dateAt = (day: number) => new Date(day * millisecondsPerDay)

function monthDates(dayNumbers: number[], monthLength: number) {
  return [...new Set(dayNumbers.map(day => day < 0 ? monthLength + 1 + day : day))]
    .filter(day => day >= 1 && day <= monthLength)
    .sort((left, right) => left - right)
}

function* occurrenceDays(start: number, rule: Rule) {
  if (rule.frequency === 'DAILY') {
    for (let day = start; day <= rule.until; day += rule.interval) yield day
    return
  }

  if (rule.frequency === 'WEEKLY') {
    const startWeek = start - (dayOfWeek(start) + 7 - rule.weekStart) % 7
    const days = [...new Set(rule.byDay ?? [dayOfWeek(start)])]
      .map(day => (day + 7 - rule.weekStart) % 7).sort((left, right) => left - right)
    for (let week = startWeek; week <= rule.until; week += 7 * rule.interval) {
      for (const offset of days) {
        const day = week + offset
        if (day >= start && day <= rule.until) yield day
      }
    }
    return
  }

  const date = dateAt(start)
  const until = dateAt(rule.until)
  const firstMonth = date.getUTCFullYear() * 12 + date.getUTCMonth()
  const lastMonth = until.getUTCFullYear() * 12 + until.getUTCMonth()
  const step = rule.interval * (rule.frequency === 'YEARLY' ? 12 : 1)
  const dayNumbers = rule.byMonthDay ?? [date.getUTCDate()]
  const boundary = new Date(0)
  for (let month = firstMonth; month <= lastMonth; month += step) {
    const year = Math.floor(month / 12)
    const monthIndex = month % 12
    boundary.setUTCFullYear(year, monthIndex + 1, 0)
    const length = boundary.getUTCDate()
    const monthStart = boundary.getTime() / millisecondsPerDay - length + 1
    for (const date of monthDates(dayNumbers, length)) {
      const day = monthStart + date - 1
      if (day >= start && day <= rule.until) yield day
    }
  }
}

export function previewRecurrence(input: RecurrenceInput): RecurrenceResult {
  const start = parseCalendarDay(input.start.trim())
  if (start === undefined) return { ok: false, field: 'start', error: 'date' }
  const limit = positiveInteger(input.limit.trim(), 100)
  if (!limit) return { ok: false, field: 'limit', error: 'limit' }
  const parsed = parseRule(input.rule)
  if (!parsed.rule) return { ok: false, field: 'rule', error: parsed.error }
  const { rule } = parsed
  if (rule.until < start) return { ok: false, field: 'rule', error: 'beforeStart' }
  const startDate = dateAt(start)
  const monthEnd = new Date(0)
  monthEnd.setUTCFullYear(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0)
  if ((rule.byDay && !rule.byDay.includes(dayOfWeek(start))) ||
      (rule.byMonthDay && !monthDates(rule.byMonthDay, monthEnd.getUTCDate()).includes(startDate.getUTCDate()))) {
    return { ok: false, field: 'rule', error: 'startMismatch' }
  }

  const dates: string[] = []
  for (const day of occurrenceDays(start, rule)) {
    if (dates.length === limit) return { ok: true, dates, end: 'preview' }
    dates.push(dateAt(day).toISOString().slice(0, 10))
    if (dates.length === rule.count) return { ok: true, dates, end: 'rule' }
  }
  return { ok: true, dates, end: rule.hasUntil ? 'rule' : 'calendar' }
}
