import { describe, expect, it } from 'vitest'
import { generateCalendarEvent, type CalendarEventInput } from '../icalendar-event-generator'

const input: CalendarEventInput = {
  mode: 'timed', title: 'Workshop', start: '2030-07-15T14:00', end: '2030-07-15T14:45',
  location: '', description: '',
}
const metadata = { uid: () => 'event-test-id', now: () => new Date('2026-12-08T06:54:32.123Z') }

function generate(patch: Partial<CalendarEventInput> = {}) {
  return generateCalendarEvent({ ...input, ...patch }, metadata)
}

function calendar(patch: Partial<CalendarEventInput> = {}) {
  const result = generate(patch)
  if (!result.ok) throw new Error(result.error.code)
  return result.value
}

describe('iCalendar event generation', () => {
  it('writes a complete UTC event with stable, unambiguous field syntax', () => {
    expect(calendar()).toBe([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//IT Tools Collection//iCalendar Event Generator//EN',
      'BEGIN:VEVENT',
      'UID:event-test-id',
      'DTSTAMP:20261208T065432Z',
      'DTSTART:20300715T140000Z',
      'DTEND:20300715T144500Z',
      'SUMMARY:Workshop',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n'))
  })

  it.each([
    ['2024-02-29', '2024-02-29', '20240301'],
    ['2030-12-30', '2030-12-31', '20310101'],
    ['0001-01-01', '0001-01-01', '00010102'],
    ['9999-12-30', '9999-12-30', '99991231'],
  ])('includes the last day of %s through %s', (start, end, exclusive) => {
    const value = calendar({ mode: 'allDay', start, end })
    expect(value).toContain('DTSTART;VALUE=DATE:' + start.replaceAll('-', '') + '\r\n')
    expect(value).toContain('DTEND;VALUE=DATE:' + exclusive + '\r\n')
  })

  it('escapes punctuation and line breaks without creating new properties', () => {
    const value = calendar({
      title: ' Rooms A, B; C \\ D ',
      location: ' Hall, floor 2 ',
      description: 'First\r\nATTENDEE:example@example.invalid\rThird\nFourth',
    })
    expect(value).toContain('SUMMARY:Rooms A\\, B\\; C \\\\ D\r\n')
    expect(value).toContain('LOCATION:Hall\\, floor 2\r\n')
    expect(value).toContain('DESCRIPTION:First\\nATTENDEE:example@example.invalid\\nThird\\nFourth\r\n')
    expect(value).not.toContain('\r\nATTENDEE:')
  })

  it('folds at 75 UTF-8 bytes, including the continuation space, without splitting Unicode', () => {
    const description = 'a'.repeat(62) + '🙂議é'.repeat(40)
    const value = calendar({ description })
    expect(value).toContain('DESCRIPTION:' + 'a'.repeat(62) + '\r\n 🙂')
    expect(value.replaceAll('\r\n ', '')).toContain('DESCRIPTION:' + description + '\r\n')
    expect(value.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true)
  })

  it.each([
    { patch: { title: '  ' }, field: 'title', code: 'titleRequired' },
    { patch: { title: 'a'.repeat(201) }, field: 'title', code: 'length', limit: 200 },
    { patch: { location: '地'.repeat(301) }, field: 'location', code: 'length', limit: 300 },
    { patch: { description: '🙂'.repeat(1001) }, field: 'description', code: 'length', limit: 2000 },
    { patch: { description: 'hello\u0000' }, field: 'description', code: 'invalidText' },
    { patch: { location: 'a\uD83D' }, field: 'location', code: 'invalidText' },
    { patch: { start: '2030-02-29T14:00' }, field: 'start', code: 'dateTime' },
    { patch: { start: '0000-01-01T00:00' }, field: 'start', code: 'dateTime' },
    { patch: { start: '2030-07-15T14:00Z' }, field: 'start', code: 'dateTime' },
    { patch: { end: '2030-07-15T24:00' }, field: 'end', code: 'dateTime' },
    { patch: { end: input.start }, field: 'end', code: 'order' },
    { patch: { end: '2030-07-15T13:59' }, field: 'end', code: 'order' },
    { patch: { mode: 'allDay', start: '2030-07-15', end: '2030-07-39' }, field: 'end', code: 'date' },
    { patch: { mode: 'allDay', start: '2030-07-15', end: '2030-07-14' }, field: 'end', code: 'dateOrder' },
    { patch: { mode: 'allDay', start: '9999-12-31', end: '9999-12-31' }, field: 'end', code: 'lastDay' },
  ] satisfies ({ patch: Partial<CalendarEventInput>; field: string; code: string; limit?: number })[])(
    'reports $code for $field', ({ patch, ...error }) => {
      expect(generate(patch)).toEqual({ ok: false, error })
    },
  )

  it('accepts exactly the limit of each text field', () => {
    expect(generate({ title: 'a'.repeat(200), location: '地'.repeat(300), description: '🙂'.repeat(1000) }).ok).toBe(true)
  })
})
