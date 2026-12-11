import { describe, expect, it } from 'vitest'
import { findMeetingWindows, meetingExample, type Availability, type MeetingDraft } from '../time-zone-meeting-planner'

const allDay = (zone: string): Availability => ({ zone, start: '00:00', end: '24:00' })

function windows(date: string, participants: readonly Availability[], duration = '30') {
  const result = findMeetingWindows({ date, duration, participants })
  if (!result.ok) throw new Error(result.error)
  return result.report.windows
}

describe('findMeetingWindows', () => {
  it('intersects working hours and reports the same instants in each time zone', () => {
    expect(findMeetingWindows(meetingExample)).toEqual({
      ok: true,
      report: {
        referenceDate: '2026-06-15',
        referenceZone: 'America/New_York',
        minimumMinutes: 30,
        windows: [{
          startUtc: '2026-06-15T13:00:00.000Z',
          endUtc: '2026-06-15T14:00:00.000Z',
          minutes: 60,
          localTimes: [
            { zone: 'America/New_York', start: '2026-06-15T09:00:00-04:00', end: '2026-06-15T10:00:00-04:00' },
            { zone: 'Europe/London', start: '2026-06-15T14:00:00+01:00', end: '2026-06-15T15:00:00+01:00' },
            { zone: 'Asia/Tokyo', start: '2026-06-15T22:00:00+09:00', end: '2026-06-15T23:00:00+09:00' },
          ],
        }],
      },
    })
    expect(windows(meetingExample.date, meetingExample.participants, '60')).toHaveLength(1)
    expect(windows(meetingExample.date, meetingExample.participants, '61')).toEqual([])
  })

  it('splits an overnight schedule at the edges of the reference date', () => {
    const found = windows('2026-12-11', [{ zone: 'UTC', start: '22:00', end: '02:00' }, allDay('Asia/Tokyo')], '120')
    expect(found).toMatchObject([
      { startUtc: '2026-12-11T00:00:00.000Z', endUtc: '2026-12-11T02:00:00.000Z', minutes: 120 },
      { startUtc: '2026-12-11T22:00:00.000Z', endUtc: '2026-12-12T00:00:00.000Z', minutes: 120 },
    ])
    expect(found[1].localTimes[1].start).toBe('2026-12-12T07:00:00+09:00')
  })

  it('uses the date in the first zone even when the other zone is a day behind', () => {
    const [wholeDay] = windows('2000-01-01', [allDay('Pacific/Kiritimati'), allDay('Pacific/Honolulu')], '1440')
    expect(wholeDay).toMatchObject({
      minutes: 1440, startUtc: '1999-12-31T10:00:00.000Z',
      localTimes: [
        { start: '2000-01-01T00:00:00+14:00', end: '2000-01-02T00:00:00+14:00' },
        { start: '1999-12-31T00:00:00-10:00', end: '2000-01-01T00:00:00-10:00' },
      ],
    })
  })

  it('preserves two separate occurrences of a repeated local interval', () => {
    const found = windows('2026-11-01', [
      { zone: 'America/New_York', start: '01:15', end: '01:45' }, allDay('UTC'),
    ])
    expect(found.map(window => [window.minutes, window.startUtc, window.localTimes[0].start])).toEqual([
      [30, '2026-11-01T05:15:00.000Z', '2026-11-01T01:15:00-04:00'],
      [30, '2026-11-01T06:15:00.000Z', '2026-11-01T01:15:00-05:00'],
    ])
    expect(windows('2026-11-01', [allDay('America/New_York'), allDay('UTC')])[0].minutes).toBe(1500)
  })

  it('measures actual elapsed minutes across a half-hour DST jump and skips nonexistent times', () => {
    const [wholeDay] = windows('2026-10-04', [allDay('Australia/Lord_Howe'), allDay('UTC')])
    expect(wholeDay.minutes).toBe(1410)
    expect(wholeDay.localTimes[0]).toMatchObject({
      start: '2026-10-04T00:00:00+10:30', end: '2026-10-05T00:00:00+11:00',
    })
    expect(windows('2026-03-08', [
      { zone: 'America/New_York', start: '02:00', end: '03:00' }, allDay('UTC'),
    ])).toEqual([])
  })

  it('finds one minute, supports the maximum participant count and excludes touching endpoints', () => {
    expect(windows('2099-12-31', [
      ...Array.from({ length: 4 }, () => allDay('UTC')),
      { zone: 'UTC', start: '23:59', end: '24:00' },
    ], '1')).toMatchObject([{ minutes: 1, endUtc: '2100-01-01T00:00:00.000Z' }])
    expect(windows('2026-12-11', [
      { zone: 'UTC', start: '09:00', end: '13:00' },
      { zone: 'UTC', start: '13:00', end: '17:00' },
    ], '1')).toEqual([])
  })

  it.each([
    ['date', { date: '2026-02-30' }],
    ['date', { date: '1999-12-31' }],
    ['date', { date: '2026-2-01' }],
    ['duration', { duration: '0' }],
    ['duration', { duration: '1.5' }],
    ['duration', { duration: '1441' }],
    ['duration', { duration: '1e2' }],
    ['count', { participants: [allDay('UTC')] }],
    ['count', { participants: Array.from({ length: 6 }, () => allDay('UTC')) }],
    ['skippedDate', { date: '2011-12-30', participants: [allDay('Pacific/Apia'), allDay('UTC')] }],
  ] as const)('reports %s for invalid dates, duration or row count', (error, update) => {
    const draft: MeetingDraft = { ...meetingExample, ...update }
    expect(findMeetingWindows(draft)).toEqual({ ok: false, error })
  })

  it.each([
    ['zone', { zone: 'Europe/Nowhere' }],
    ['zone', { zone: '+05:30' }],
    ['start', { start: '24:00' }],
    ['end', { end: '24:01' }],
    ['end', { end: '9:00' }],
    ['equal', { start: '17:00', end: '17:00' }],
  ] as const)('pinpoints the row with invalid %s', (error, update) => {
    const participants = [allDay('UTC'), { ...meetingExample.participants[0], ...update }]
    expect(findMeetingWindows({ ...meetingExample, participants })).toEqual({ ok: false, error, participant: 1 })
  })
})
