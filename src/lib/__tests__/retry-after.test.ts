import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { calculateRetryAfter, RetryAfterError } from '../retry-after'

const ref = '2026-11-29T12:00:00.250Z'
function error(header: string, reference: string, code: string, field: string) {
  try { calculateRetryAfter(header, reference); throw new Error('Expected validation failure') }
  catch (caught) {
    expect(caught).toBeInstanceOf(RetryAfterError)
    expect(caught).toMatchObject({ code, field })
  }
}
describe('Retry-After interpretation', () => {
  it('starts relative seconds at receipt, preserves milliseconds and normalizes leading zeros', () => {
    expect(calculateRetryAfter(' \t00120\t ', ref)).toEqual({
      kind: 'seconds', normalized: '120', referenceUtc: ref,
      targetUtc: '2026-11-29T12:02:00.250Z', retryUtc: '2026-11-29T12:02:00.250Z',
      delayMs: 120000, waitSeconds: 120, status: 'wait',
    })
  })
  it('keeps absolute target and rounds fractional waits up', () => {
    expect(calculateRetryAfter('Sun, 29 Nov 2026 12:02:00 GMT', ref)).toMatchObject({
      kind: 'date', targetUtc: '2026-11-29T12:02:00.000Z', delayMs: 119750, waitSeconds: 120, status: 'wait',
    })
    expect(calculateRetryAfter('Sun, 29 Nov 2026 12:00:01 GMT', '2026-11-29T12:00:00.999Z')).toMatchObject({ delayMs: 1, waitSeconds: 1 })
  })
  it('clamps past dates, retains the header target and distinguishes exact equality', () => {
    expect(calculateRetryAfter('Sun, 29 Nov 2026 12:00:00 GMT', ref)).toMatchObject({
      delayMs: 0, waitSeconds: 0, retryUtc: ref, targetUtc: '2026-11-29T12:00:00.000Z', status: 'past',
    })
    expect(calculateRetryAfter('Sun, 29 Nov 2026 12:00:00 GMT', '2026-11-29T12:00:00Z').status).toBe('due')
    expect(calculateRetryAfter('0', ref)).toMatchObject({ delayMs: 0, retryUtc: ref, status: 'due' })
  })
  it('accepts leap days and 1–3 millisecond digits without timezone inference', () => {
    expect(calculateRetryAfter('1', '2000-02-29T23:59:59.1Z').retryUtc).toBe('2000-03-01T00:00:00.100Z')
    expect(calculateRetryAfter('0', '2000-02-29T23:59:59.12Z').retryUtc).toBe('2000-02-29T23:59:59.120Z')
    expect(calculateRetryAfter('Tue, 29 Feb 2000 12:00:00 GMT', '2000-02-29T11:59:59Z').delayMs).toBe(1000)
  })
  it('handles early years without the JavaScript Date.UTC 1900 offset', () => {
    expect(calculateRetryAfter('1', '0001-01-01T00:00:00Z').retryUtc).toBe('0001-01-01T00:00:01.000Z')
    expect(calculateRetryAfter('0', '0099-12-31T23:59:59Z').retryUtc).toBe('0099-12-31T23:59:59.000Z')
    expect(calculateRetryAfter('Mon, 01 Jan 1601 00:00:00 GMT', '0001-01-01T00:00:00Z').targetUtc).toBe('1601-01-01T00:00:00.000Z')
  })
  it('enforces the last representable year before converting seconds to Number', () => {
    const last = '9999-12-31T23:59:59.999Z'
    expect(calculateRetryAfter('0', last).retryUtc).toBe(last)
    error('1', last, 'range', 'header')
    expect(calculateRetryAfter('315537897599', '0001-01-01T00:00:00.999Z').retryUtc).toBe(last)
    error('315537897600', '0001-01-01T00:00:00Z', 'range', 'header')
    error('9'.repeat(200), ref, 'range', 'header')
  })
  it.each(['-1', '+1', '1.5', '1e3', '١٢٠', '120 seconds', '120, 240', 'Retry-After: 120', '120\n', '120\r\nX: value', 'Sunday, 29-Nov-26 12:00:00 GMT', 'Sun Nov 29 12:00:00 2026', 'sun, 29 Nov 2026 12:00:00 GMT', 'Sun, 29 Nov 2026 12:00:00 UTC', 'Mon, 29 Nov 2026 12:00:00 GMT', 'Sun, 31 Feb 2026 12:00:00 GMT', 'Sun, 29 Nov 2026 24:00:00 GMT', 'Sun, 29 Nov 2026 12:60:00 GMT', 'Sun, 29 Nov 2026 12:00:60 GMT', 'Wed, 01 Jan 1600 00:00:00 GMT'])(
    'rejects invalid header %s', value => error(value, ref, 'header', 'header'),
  )
  it.each(['2026-02-29T12:00:00Z', '1900-02-29T12:00:00Z', '0000-01-01T00:00:00Z', '2026-00-01T00:00:00Z', '2026-13-01T00:00:00Z', '2026-01-00T00:00:00Z', '2026-11-29T24:00:00Z', '2026-11-29T12:00:60Z', '2026-11-29T12:00Z', '2026-11-29T12:00:00+00:00', '2026-11-29T12:00:00.1234Z', '2026-11-29 12:00:00Z', '10000-01-01T00:00:00Z', '2026-11-29T12:00:00Z\n'])(
    'rejects invalid reference %s', value => error('120', value, 'reference', 'reference'),
  )
  it('validates empty values and field lengths before parsing', () => {
    error(' \t ', ref, 'required', 'header')
    error('1', '', 'required', 'reference')
    error('0'.repeat(201), ref, 'limit', 'header')
    expect(calculateRetryAfter('0'.repeat(200), ref).normalized).toBe('0')
    error('0', ' '.repeat(201), 'limit', 'reference')
    expect(calculateRetryAfter('0', ref.padEnd(200, ' ')).referenceUtc).toBe(ref)
  })
  it('matches independent millisecond arithmetic for generated dates and relative delays', () => {
    fc.assert(fc.property(
      fc.integer({ min: 946684800000, max: 4102444799999 }),
      fc.integer({ min: 0, max: 100000000 }),
      (receipt, seconds) => {
        const reference = new Date(receipt).toISOString()
        const relative = calculateRetryAfter(String(seconds), reference)
        expect(relative.delayMs).toBe(seconds * 1000)
        expect(relative.retryUtc).toBe(new Date(receipt + seconds * 1000).toISOString())
        const target = Math.floor((receipt + seconds * 1000) / 1000) * 1000
        const absolute = calculateRetryAfter(new Date(target).toUTCString(), reference)
        expect(absolute.delayMs).toBe(Math.max(0, target - receipt))
        expect(absolute.waitSeconds).toBe(Math.ceil(absolute.delayMs / 1000))
      },
    ), { numRuns: 300 })
  })
})
