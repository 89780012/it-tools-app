export interface CalendarEventInput {
  mode: 'timed' | 'allDay'
  title: string
  start: string
  end: string
  location: string
  description: string
}

export const textLimits = { title: 200, location: 300, description: 2000 } as const
const textFields = ['title', 'location', 'description'] as const
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const forbiddenText = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uD800-\uDFFF]/u
const CRLF = '\r\n'

type EventError =
  | { field: 'title'; code: 'titleRequired' }
  | { field: (typeof textFields)[number]; code: 'invalidText' }
  | { field: (typeof textFields)[number]; code: 'length'; limit: number }
  | { field: 'start' | 'end'; code: 'date' | 'dateTime' }
  | { field: 'end'; code: 'order' | 'dateOrder' | 'lastDay' }

type EventResult = { ok: true; value: string } | { ok: false; error: EventError }

function parseDate(value: string, allDay: boolean): Date | undefined {
  if (!(allDay ? datePattern : dateTimePattern).test(value) || value.startsWith('0000')) return
  const date = new Date(value + (allDay ? 'T00:00:00Z' : ':00Z'))
  // Date can normalize an invalid day or 24:00 to the next date.
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, value.length) === value) return date
}

function formatUtc(date: Date, allDay: boolean): string {
  const iso = date.toISOString()
  return allDay ? iso.slice(0, 10).replaceAll('-', '') : iso.slice(0, 19).replace(/[-:]/g, '') + 'Z'
}

function escapeText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
}

function foldLine(line: string, encoder: TextEncoder): string {
  let folded = ''
  let lineBytes = 0
  for (const character of line) {
    const bytes = encoder.encode(character).length
    if (lineBytes + bytes > 75) {
      folded += CRLF + ' '
      lineBytes = 1
    }
    folded += character
    lineBytes += bytes
  }
  return folded
}

function createUid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function generateCalendarEvent(
  input: CalendarEventInput,
  { uid = createUid, now = () => new Date() }: { uid?: () => string; now?: () => Date } = {},
): EventResult {
  const title = input.title.trim()
  if (!title) return { ok: false, error: { code: 'titleRequired', field: 'title' } }
  for (const field of textFields) {
    const text = input[field]
    if (text.length > textLimits[field]) {
      return { ok: false, error: { code: 'length', field, limit: textLimits[field] } }
    }
    if (forbiddenText.test(text)) return { ok: false, error: { code: 'invalidText', field } }
  }

  const allDay = input.mode === 'allDay'
  const dateError = allDay ? 'date' : 'dateTime'
  const start = parseDate(input.start, allDay)
  if (!start) return { ok: false, error: { code: dateError, field: 'start' } }
  const end = parseDate(input.end, allDay)
  if (!end) return { ok: false, error: { code: dateError, field: 'end' } }
  if (end < start || (!allDay && end.getTime() === start.getTime())) {
    return { ok: false, error: { code: allDay ? 'dateOrder' : 'order', field: 'end' } }
  }
  if (allDay) {
    if (input.end === '9999-12-31') return { ok: false, error: { code: 'lastDay', field: 'end' } }
    // The form takes an inclusive last day. iCalendar DTEND is exclusive.
    end.setUTCDate(end.getUTCDate() + 1)
  }

  const dateParameter = allDay ? ';VALUE=DATE' : ''
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//IT Tools Collection//iCalendar Event Generator//EN',
    'BEGIN:VEVENT',
    'UID:' + uid(),
    'DTSTAMP:' + formatUtc(now(), false),
    'DTSTART' + dateParameter + ':' + formatUtc(start, allDay),
    'DTEND' + dateParameter + ':' + formatUtc(end, allDay),
    'SUMMARY:' + escapeText(title),
  ]
  const location = input.location.trim()
  if (location) lines.push('LOCATION:' + escapeText(location))
  if (input.description) lines.push('DESCRIPTION:' + escapeText(input.description))
  lines.push('END:VEVENT', 'END:VCALENDAR')
  const encoder = new TextEncoder()
  return { ok: true, value: lines.map(line => foldLine(line, encoder)).join(CRLF) + CRLF }
}
