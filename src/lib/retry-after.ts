export type RetryField = 'header' | 'reference'
export class RetryAfterError extends Error {
  constructor(public code: 'required' | 'limit' | 'header' | 'reference' | 'range', public field: RetryField) {
    super(code)
  }
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const lastMillisecond = 253402300799999 // 9999-12-31T23:59:59.999Z

function calendarTime(year: number, month: number, day: number, hour: number, minute: number, second: number, millisecond = 0): number | undefined {
  const date = new Date(0)
  date.setUTCFullYear(year, month, day)
  date.setUTCHours(hour, minute, second, millisecond)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second) return undefined
  return date.getTime()
}

function input(raw: string, field: RetryField) {
  if (raw.length > 200) throw new RetryAfterError('limit', field)
  // Only HTTP optional whitespace is stripped; embedded newlines stay invalid.
  const value = raw.replace(/^[\t ]+|[\t ]+$/g, '')
  if (!value) throw new RetryAfterError('required', field)
  return value
}

export function calculateRetryAfter(rawHeader: string, rawReference: string) {
  const header = input(rawHeader, 'header')
  const reference = input(rawReference, 'reference')
  const iso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(reference)
  if (!iso || Number(iso[1]) < 1) throw new RetryAfterError('reference', 'reference')
  const referenceMs = calendarTime(+iso[1], +iso[2] - 1, +iso[3], +iso[4], +iso[5], +iso[6], +(iso[7] ?? '').padEnd(3, '0'))
  if (referenceMs === undefined) throw new RetryAfterError('reference', 'reference')
  let targetMs: number
  let normalized: string
  const kind = /^[0-9]+$/.test(header) ? 'seconds' : 'date'
  if (kind === 'seconds') {
    const seconds = BigInt(header)
    if (seconds > BigInt(Math.floor((lastMillisecond - referenceMs) / 1000))) throw new RetryAfterError('range', 'header')
    targetMs = referenceMs + Number(seconds) * 1000
    normalized = seconds.toString()
  } else {
    const date = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(header)
    if (!date || +date[4] < 1601) throw new RetryAfterError('header', 'header')
    const parsed = calendarTime(+date[4], months.indexOf(date[3]), +date[2], +date[5], +date[6], +date[7])
    if (parsed === undefined || weekdays[new Date(parsed).getUTCDay()] !== date[1]) throw new RetryAfterError('header', 'header')
    targetMs = parsed
    normalized = header
  }
  const delayMs = Math.max(0, targetMs - referenceMs)
  const waitSeconds = Math.ceil(delayMs / 1000)
  return {
    kind, normalized,
    referenceUtc: new Date(referenceMs).toISOString(),
    targetUtc: new Date(targetMs).toISOString(),
    retryUtc: new Date(Math.max(targetMs, referenceMs)).toISOString(),
    delayMs, waitSeconds,
    status: targetMs < referenceMs ? 'past' : targetMs === referenceMs ? 'due' : 'wait',
  }
}
