import { describe, expect, it } from 'vitest'
import { accessLogExample, accessLogLimits, AccessLogError, analyzeAccessLog } from '../http-access-log-analyzer'

function entry(request = 'GET / HTTP/1.1', status = '200', bytes = '0', timestamp = '24/Dec/2026:01:00:00 +0000') {
  return `192.0.2.10 - - [${timestamp}] "${request}" ${status} ${bytes}`
}

describe('analyzeAccessLog', () => {
  it('groups queries while preserving case, slashes and escapes, and handles both log formats', () => {
    const report = analyzeAccessLog([
      String.raw`${entry('GET /Docs?session=private HTTP/2', '200', '4')} "https://example.test/" "Agent with \"quotes\""`,
      entry('GET https://example.test/Docs?lang=fr HTTP/1.1'),
      entry('GET /Docs/ HTTP/1.1', '404', '10'),
      entry('GET /docs%2Fsub#fragment HTTP/1.1', '401', '-'),
      entry('GET /docs%2fsub HTTP/1.1', '401', '-'),
      entry('GET http://example.test?key=hidden HTTP/1.0', '301', '1'),
    ].join('\r\n'))
    expect(report).toEqual({
      entries: 6,
      firstTimestamp: '2026-12-24T01:00:00.000Z',
      lastTimestamp: '2026-12-24T01:00:00.000Z',
      responseBytes: '15',
      entriesWithoutByteCount: 2,
      entriesWithoutPath: 0,
      statusCodes: [{ status: 200, count: 2 }, { status: 301, count: 1 }, { status: 401, count: 2 }, { status: 404, count: 1 }],
      paths: [{ path: '/Docs', count: 2 }, { path: '/', count: 1 }, { path: '/Docs/', count: 1 },
        { path: '/docs%2Fsub', count: 1 }, { path: '/docs%2fsub', count: 1 }],
    })
    expect(JSON.stringify(report)).not.toMatch(/session|example\.test|192\.0\.2\.10|Agent/)
  })

  it('retains errors and pathless request targets, and sums byte counts exactly', () => {
    const report = analyzeAccessLog([
      entry('CONNECT example.test:443 HTTP/1.1', '200', '99999999999999999999'),
      entry('OPTIONS * HTTP/1.1', '204', '0'),
      entry('-', '408', '-'),
      entry('broken request', '400', '2'),
    ].join('\r'))
    expect(report).toMatchObject({
      entries: 4,
      responseBytes: '100000000000000000001',
      entriesWithoutByteCount: 1,
      entriesWithoutPath: 4,
      paths: [],
      statusCodes: [{ status: 200, count: 1 }, { status: 204, count: 1 }, { status: 400, count: 1 }, { status: 408, count: 1 }],
    })
  })

  it('uses timestamp offsets and chronological extrema regardless of input order', () => {
    const report = analyzeAccessLog([
      entry(undefined, '599', '0', '29/Feb/2024:02:00:00 -0530'),
      entry(undefined, '100', '0', '29/Feb/2024:00:12:00 +0545'),
      entry(undefined, '100', '0', '29/Feb/2024:02:50:00 +0230'),
    ].join('\n'))
    expect(report.firstTimestamp).toBe('2024-02-28T18:27:00.000Z')
    expect(report.lastTimestamp).toBe('2024-02-29T07:30:00.000Z')
    expect(analyzeAccessLog(entry(undefined, '200', '0', '01/Jan/0001:00:00:00 +0000')).firstTimestamp)
      .toBe('0001-01-01T00:00:00.000Z')
  })

  it.each([
    ['unstructured line', 'format'],
    [`${entry()} "referer without an agent"`, 'format'],
    [entry(undefined, '200', '0', '29/Feb/2025:12:00:00 +0000'), 'timestamp'],
    [entry(undefined, '200', '0', '31/Apr/2026:00:00:00 +0800'), 'timestamp'],
    [entry(undefined, '200', '0', '24/Dec/2026:24:00:00 +0800'), 'timestamp'],
    [entry(undefined, '200', '0', '24/Dec/2026:01:00:00 +0060'), 'timestamp'],
    [entry(undefined, '600'), 'status'],
    [entry(undefined, '099'), 'status'],
    [entry(undefined, '200', '-1'), 'bytes'],
    [entry(undefined, '200', '100000000000000000000'), 'bytes'],
  ])('rejects the first malformed entry (%s) with its physical line number', (invalid, code) => {
    expect(() => analyzeAccessLog(`  \r\n${entry()}\r\n\t\r\n${invalid}\r\n${entry()}`))
      .toThrow(expect.objectContaining({ code, line: 4 }))
  })

  it('enforces input bounds, with blank lines excluded from the entry limit', () => {
    expect(() => analyzeAccessLog('\r\n \t')).toThrow(AccessLogError)
    expect(() => analyzeAccessLog('')).toThrow(expect.objectContaining({ code: 'required' }))
    const padded = entry().padEnd(accessLogLimits.characters)
    expect(analyzeAccessLog(padded).entries).toBe(1)
    expect(() => analyzeAccessLog(padded + ' ')).toThrow(expect.objectContaining({ code: 'length' }))
    const batch = `${entry()}\n`.repeat(accessLogLimits.entries)
    expect(analyzeAccessLog(batch).paths).toEqual([{ path: '/', count: accessLogLimits.entries }])
    expect(() => analyzeAccessLog(`${batch}\n${entry()}`))
      .toThrow(expect.objectContaining({ code: 'entries', line: accessLogLimits.entries + 2 }))
  })

  it('includes the built-in example in its supported format', () => {
    expect(analyzeAccessLog(accessLogExample)).toMatchObject({ entries: 4, responseBytes: '2646', entriesWithoutByteCount: 1 })
  })
})
