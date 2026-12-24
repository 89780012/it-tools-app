export const accessLogLimits = { characters: 500_000, entries: 5_000 }

type ErrorCode = 'required' | 'length' | 'entries' | 'format' | 'timestamp' | 'status' | 'bytes'

export class AccessLogError extends Error {
  constructor(public readonly code: ErrorCode, public readonly line = 0) {
    super(code)
  }
}

export interface AccessLogReport {
  entries: number
  firstTimestamp: string
  lastTimestamp: string
  responseBytes: string
  entriesWithoutByteCount: number
  entriesWithoutPath: number
  statusCodes: { status: number; count: number }[]
  paths: { path: string; count: number }[]
}

export const accessLogExample = [
  '192.0.2.10 - - [24/Dec/2026:09:00:00 +0800] "GET /docs?lang=en HTTP/1.1" 200 1200 "-" "ExampleBrowser/1.0"',
  '192.0.2.11 - - [24/Dec/2026:09:00:04 +0800] "GET /docs?lang=zh HTTP/2.0" 200 1350',
  '192.0.2.10 - - [24/Dec/2026:09:00:07 +0800] "GET /old-page HTTP/1.1" 404 96',
  '192.0.2.12 - - [24/Dec/2026:09:00:12 +0800] "HEAD /health HTTP/1.1" 503 -',
].join('\n')

// Common fields followed by the optional Combined pair. Match quoted fields
// without decoding escaped text or treating escaped quotes as delimiters.
const accessLine = /^[^ \t]+[ \t]+[^ \t]+[ \t]+[^ \t]+[ \t]+\[([^\]]+)\][ \t]+"((?:[^"\\]|\\.)*)"[ \t]+([^ \t]+)[ \t]+([^ \t]+)(?:[ \t]+"(?:[^"\\]|\\.)*"[ \t]+"(?:[^"\\]|\\.)*")?$/
const requestLine = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+ ([^\x00-\x20\x7f]+) HTTP\/[0-9]+(?:\.[0-9]+)?$/
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function timestamp(value: string, line: number) {
  const match = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(value)
  if (!match) throw new AccessLogError('timestamp', line)
  const [, day, month, year, hour, minute, second, sign, offsetHours, offsetMinutes] = match
  const monthIndex = months.indexOf(month)
  if (monthIndex < 0 || +year < 1 || +day < 1 || +hour > 23 || +minute > 59 || +second > 59 ||
      +offsetHours > 23 || +offsetMinutes > 59) throw new AccessLogError('timestamp', line)

  const date = new Date(0)
  date.setUTCFullYear(+year, monthIndex, +day)
  if (date.getUTCDate() !== +day) throw new AccessLogError('timestamp', line)
  date.setUTCHours(+hour, +minute, +second)
  const offset = (+offsetHours * 60 + +offsetMinutes) * (sign === '+' ? 1 : -1)
  return date.getTime() - offset * 60_000
}

function requestPath(request: string) {
  const match = requestLine.exec(request)
  if (!match) return undefined
  const target = match[1]
  const path = target.split(/[?#]/, 1)[0]
  if (path.startsWith('/')) return path
  const absoluteUrl = /^https?:\/\/[^/]+(\/.*)?$/i.exec(path)
  return absoluteUrl ? absoluteUrl[1] ?? '/' : undefined
}

export function analyzeAccessLog(source: string): AccessLogReport {
  if (source.length > accessLogLimits.characters) throw new AccessLogError('length')

  const statuses = new Map<number, number>()
  const paths = new Map<string, number>()
  let entries = 0
  let responseBytes = 0n
  let entriesWithoutByteCount = 0
  let entriesWithoutPath = 0
  let first = Infinity
  let last = -Infinity

  const lines = source.split(/\r\n|\r|\n/)
  for (const [index, raw] of lines.entries()) {
    const line = index + 1
    const value = raw.trim()
    if (!value) continue
    entries += 1
    if (entries > accessLogLimits.entries) throw new AccessLogError('entries', line)
    const match = accessLine.exec(value)
    if (!match) throw new AccessLogError('format', line)
    const [, rawTimestamp, request, status, bytes] = match
    const time = timestamp(rawTimestamp, line)
    const path = requestPath(request)
    if (!/^[1-5][0-9]{2}$/.test(status)) throw new AccessLogError('status', line)
    if (!/^(?:-|[0-9]{1,20})$/.test(bytes)) throw new AccessLogError('bytes', line)

    first = Math.min(first, time)
    last = Math.max(last, time)
    const statusCode = Number(status)
    statuses.set(statusCode, (statuses.get(statusCode) ?? 0) + 1)
    if (path === undefined) entriesWithoutPath += 1
    else paths.set(path, (paths.get(path) ?? 0) + 1)
    if (bytes === '-') entriesWithoutByteCount += 1
    else responseBytes += BigInt(bytes)
  }

  if (!entries) throw new AccessLogError('required')
  return {
    entries,
    firstTimestamp: new Date(first).toISOString(),
    lastTimestamp: new Date(last).toISOString(),
    responseBytes: responseBytes.toString(),
    entriesWithoutByteCount,
    entriesWithoutPath,
    statusCodes: Array.from(statuses, ([status, count]) => ({ status, count })).sort((a, b) => a.status - b.status),
    paths: Array.from(paths, ([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count || (a.path < b.path ? -1 : 1)),
  }
}
