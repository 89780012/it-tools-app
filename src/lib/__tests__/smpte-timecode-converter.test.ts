import { describe, expect, it } from 'vitest'
import { convertTimecode, lastFrameIndex, timecodeRateOptions, type TimecodeRate } from '../smpte-timecode-converter'

const toIndex = (timecode: string, rate: TimecodeRate = '29.97-df') => convertTimecode('toIndex', rate, timecode)
const toTimecode = (index: number | string, rate: TimecodeRate = '29.97-df') => convertTimecode('toTimecode', rate, String(index))

describe('SMPTE timecode conversion', () => {
  it.each([
    ['29.97-df', '00:00:00;00', '0'],
    ['29.97-df', '00:00:59;29', '1799'],
    ['29.97-df', '00:01:00;02', '1800'],
    ['29.97-df', '00:09:59;29', '17981'],
    ['29.97-df', '00:10:00;00', '17982'],
    ['29.97-df', '01:00:00;00', '107892'],
    ['59.94-df', '00:01:00;04', '3600'],
    ['59.94-df', '01:00:00;00', '215784'],
    ['23.976', '01:00:00:00', '86400'],
    ['25', '00:00:01:24', '49'],
    ['29.97-ndf', '01:00:00:00', '108000'],
    ['59.94-ndf', '01:00:00:00', '216000'],
  ] as const)('converts %s %s and index %s in both directions', (rate, timecode, index) => {
    expect(toIndex(timecode, rate)).toEqual({ ok: true, value: index })
    expect(toTimecode(index, rate)).toEqual({ ok: true, value: timecode })
  })

  it.each(timecodeRateOptions)('enforces the %s 24-hour wrap boundary', rate => {
    const end = lastFrameIndex(rate)
    const last = toTimecode(end, rate)
    expect(last).toMatchObject({ ok: true, value: /^23:59:59[:;]\d{2}$/ })
    if (last.ok) expect(toIndex(last.value, rate)).toEqual({ ok: true, value: String(end) })
    expect(toTimecode(end + 1, rate)).toEqual({ ok: false, error: 'indexRange' })
    expect(toIndex(rate.endsWith('-df') ? '24:00:00;00' : '24:00:00:00', rate)).toEqual({ ok: false, error: 'timecodeRange' })
  })

  it.each([
    ['29.97-df', 30, 2, 2589407],
    ['59.94-df', 60, 4, 5178815],
  ] as const)('keeps every minute boundary contiguous at %s', (rate, nominal, skipped, end) => {
    let index = 0
    const pad = (part: number) => String(part).padStart(2, '0')
    for (let minute = 0; minute < 24 * 60; minute++) {
      const start = minute % 10 === 0 ? 0 : skipped
      const hhmm = `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`
      const firstLabel = `${hhmm}:00;${pad(start)}`
      expect(toTimecode(index, rate)).toEqual({ ok: true, value: firstLabel })
      expect(toIndex(firstLabel, rate)).toEqual({ ok: true, value: String(index) })
      if (start) expect(toIndex(`${hhmm}:00;${pad(start - 1)}`, rate)).toEqual({ ok: false, error: 'skippedLabel' })
      index += nominal * 60 - start
      expect(toTimecode(index - 1, rate)).toEqual({ ok: true, value: `${hhmm}:59;${pad(nominal - 1)}` })
    }
    expect(lastFrameIndex(rate)).toBe(end)
  })

  it.each(['', '0:01:00;02', '00:01:00:02', '00:01:00.02', '00:01:00;02\n00:02:00;02'])('rejects malformed or mismatched drop-frame labels (%j)', input => {
    expect(toIndex(input)).toEqual({ ok: false, error: 'timecodeFormat' })
  })

  it.each(['00:60:00;00', '00:00:60;00', '00:00:00;30'])('rejects invalid timecode fields (%j)', input => {
    expect(toIndex(input)).toEqual({ ok: false, error: 'timecodeRange' })
  })

  it.each(['', '-1', '+1', '1e2', '1.0', '1,800', '1 800', '0'.repeat(33)])('rejects invalid frame indexes (%j)', input => {
    expect(toTimecode(input)).toEqual({ ok: false, error: 'indexFormat' })
  })

  it('enforces the selected separator and frame range and normalizes localized digits', () => {
    expect(toIndex('00:00:00;00', '30')).toEqual({ ok: false, error: 'timecodeFormat' })
    expect(toIndex('00:00:00:50', '50')).toEqual({ ok: false, error: 'timecodeRange' })
    expect(toTimecode('9'.repeat(32))).toEqual({ ok: false, error: 'indexRange' })
    expect(toIndex('  ٠٠:٠١:٠٠;٠٢\t')).toEqual({ ok: true, value: '1800' })
    expect(toTimecode(' ००१८०० ')).toEqual({ ok: true, value: '00:01:00;02' })
  })
})
