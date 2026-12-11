const minuteMs = 60_000
const dayMinutes = 24 * 60

export const maxMeetingParticipants = 5
export const maxMeetingMinutes = dayMinutes

export interface Availability {
  zone: string
  start: string
  end: string
}

export interface MeetingDraft {
  date: string
  duration: string
  participants: readonly Availability[]
}

export const meetingExample: MeetingDraft = {
  date: '2026-06-15',
  duration: '30',
  participants: [
    { zone: 'America/New_York', start: '09:00', end: '17:00' },
    { zone: 'Europe/London', start: '09:00', end: '18:00' },
    { zone: 'Asia/Tokyo', start: '19:00', end: '23:00' },
  ],
}

type Participant = {
  zone: string
  clock: Intl.DateTimeFormat
  start: number
  end: number
}

type LocalTime = { date: string; hour: string; minute: string }

export interface MeetingWindow {
  startUtc: string
  endUtc: string
  minutes: number
  localTimes: { zone: string; start: string; end: string }[]
}

interface MeetingReport {
  referenceDate: string
  referenceZone: string
  minimumMinutes: number
  windows: MeetingWindow[]
}

type Failure =
  | { ok: false; error: 'date' | 'duration' | 'count' | 'skippedDate' }
  | { ok: false; error: 'zone' | 'start' | 'end' | 'equal'; participant: number }

function clockMinutes(value: string, allowEndOfDay = false) {
  if (allowEndOfDay && value === '24:00') return dayMinutes
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN
}

function localAt(clock: Intl.DateTimeFormat, instant: number): LocalTime {
  let year = ''
  let month = ''
  let day = ''
  let hour = ''
  let minute = ''
  for (const part of clock.formatToParts(instant)) {
    switch (part.type) {
      case 'year':
        year = part.value
        break
      case 'month':
        month = part.value
        break
      case 'day':
        day = part.value
        break
      case 'hour':
        hour = part.value
        break
      case 'minute':
        minute = part.value
        break
    }
  }
  return { date: `${year}-${month}-${day}`, hour, minute }
}

function availableAt(participant: Participant, local: LocalTime) {
  const minutes = Number(local.hour) * 60 + Number(local.minute)
  return participant.start < participant.end
    ? minutes >= participant.start && minutes < participant.end
    : minutes >= participant.start || minutes < participant.end
}

function localTimestamp(clock: Intl.DateTimeFormat, instant: number) {
  const { date, hour, minute } = localAt(clock, instant)
  const wallTime = `${date}T${hour}:${minute}:00`
  const offset = (Date.parse(wallTime + 'Z') - instant) / minuteMs
  const sign = offset < 0 ? '-' : '+'
  const magnitude = Math.abs(offset)
  const hours = String(Math.floor(magnitude / 60)).padStart(2, '0')
  const minutes = String(magnitude % 60).padStart(2, '0')
  return `${wallTime}${sign}${hours}:${minutes}`
}

function describeWindow(participants: Participant[], start: number, end: number): MeetingWindow {
  return {
    startUtc: new Date(start).toISOString(),
    endUtc: new Date(end).toISOString(),
    minutes: (end - start) / minuteMs,
    localTimes: participants.map(({ zone, clock }) => ({
      zone,
      start: localTimestamp(clock, start),
      end: localTimestamp(clock, end),
    })),
  }
}

export function findMeetingWindows(draft: MeetingDraft): { ok: true; report: MeetingReport } | Failure {
  const { date, duration, participants } = draft
  const midnight = Date.parse(`${date}T00:00:00Z`)
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== date) return { ok: false, error: 'date' }

  const minimum = Number(duration)
  if (!/^\d{1,4}$/.test(duration) || minimum < 1 || minimum > maxMeetingMinutes) {
    return { ok: false, error: 'duration' }
  }
  if (participants.length < 2 || participants.length > maxMeetingParticipants) {
    return { ok: false, error: 'count' }
  }

  const schedules: Participant[] = []
  for (const [participant, { zone: input, start: from, end: to }] of participants.entries()) {
    const zone = input.trim()
    if (!/^(?:UTC|[a-z][a-z0-9_+-]*(?:\/[a-z][a-z0-9_+-]*)+)$/i.test(zone)) {
      return { ok: false, error: 'zone', participant }
    }
    let clock: Intl.DateTimeFormat
    try {
      clock = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone, calendar: 'gregory', numberingSystem: 'latn',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      })
    } catch {
      return { ok: false, error: 'zone', participant }
    }
    const start = clockMinutes(from.trim())
    const end = clockMinutes(to.trim(), true)
    if (Number.isNaN(start)) return { ok: false, error: 'start', participant }
    if (Number.isNaN(end)) return { ok: false, error: 'end', participant }
    if (start === end) return { ok: false, error: 'equal', participant }
    schedules.push({ zone: clock.resolvedOptions().timeZone, clock, start, end })
  }

  const [reference, ...others] = schedules
  const windowSize = dayMinutes * minuteMs
  const windows: MeetingWindow[] = []
  let hasDate = false
  let start: number | undefined

  // IANA offsets are within a day of UTC. Evaluate real minutes to handle
  // skipped and repeated wall times, including transitions away from midnight.
  for (let instant = midnight - windowSize; instant <= midnight + 2 * windowSize; instant += minuteMs) {
    const local = localAt(reference.clock, instant)
    if (local.date === date) {
      hasDate = true
      if (availableAt(reference, local) && others.every(p => availableAt(p, localAt(p.clock, instant)))) {
        start ??= instant
        continue
      }
    }
    if (start !== undefined && (instant - start) / minuteMs >= minimum) {
      windows.push(describeWindow(schedules, start, instant))
    }
    start = undefined
  }
  if (!hasDate) return { ok: false, error: 'skippedDate' }

  return { ok: true, report: { referenceDate: date, referenceZone: reference.zone, minimumMinutes: minimum, windows } }
}
