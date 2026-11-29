import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { shiftSrt, srtTime, SRT_EXAMPLE, SrtError } from '../srt-time-shifter'

const cue = (start = '00:00:02,000', end = '00:00:04,500', body = 'Text', id = '1') => `${id}\n${start} --> ${end}\n${body}`
function reject(source: string, offset: string, code: SrtError['code'], index = 0) {
  expect(() => shiftSrt(source, offset)).toThrow(SrtError)
  try { shiftSrt(source, offset) } catch (error) {
    expect(error).toMatchObject({ code, field: code === 'offset' ? 'offset' : 'source', cue: index })
  }
}
describe('bounded, exact SRT subtitle shifts', () => {
  it('shifts every timestamp and reports the true earliest/latest times', () => {
    expect(shiftSrt(SRT_EXAMPLE, '+1500')).toEqual({
      output: '1\n00:00:03,500 --> 00:00:06,000\nHello, world!\n\n2\n00:00:06,750 --> 00:00:08,500\nSecond subtitle.\nTwo lines.\n',
      count: 2, offset: 1500, earliest: 3500, latest: 8500,
    })
    expect(shiftSrt(SRT_EXAMPLE, '-2000')).toMatchObject({ earliest: 0, latest: 5000 })
  })
  it('handles millisecond, second, minute, hour and day carries exactly', () => {
    const result = shiftSrt(cue('00:59:59,999', '23:59:59,999'), '1')
    expect(result.output).toBe(cue('01:00:00,000', '24:00:00,000') + '\n')
    expect(shiftSrt(cue('24:00:00,000', '24:00:00,001'), '-86400000').output).toBe(cue('00:00:00,000', '00:00:00,001') + '\n')
    expect(shiftSrt(cue('00:00:00,000', '00:00:00,000'), '86400000').output).toBe(cue('24:00:00,000', '24:00:00,000') + '\n')
  })
  it('accepts zero duration and exact 0/99-hour bounds, rejecting any overflow without partial output', () => {
    expect(shiftSrt(cue('99:59:59,999', '99:59:59,999'), '0').latest).toBe(359999999)
    expect(shiftSrt(cue('00:00:00,001', '00:00:00,001'), '-1').earliest).toBe(0)
    reject(cue('00:00:00,000', '00:00:00,001'), '-1', 'bounds', 1)
    reject(cue('99:59:59,999', '99:59:59,999'), '1', 'bounds', 1)
    reject(cue() + '\n\n' + cue('00:00:00,000', '00:00:00,000'), '-1', 'bounds', 2)
  })
  it('preserves order, overlaps, duplicate/zero-padded identifiers, Unicode, whitespace and markup', () => {
    const input = cue('00:00:05,000', '00:00:09,000', '  你好 🌍\n\t<i>مرحبا</i>  ', '0009') + '\n\n' + cue('00:00:02,000', '00:00:06,000', '<script>alert(1)</script>', '0009')
    expect(shiftSrt(input, '0')).toEqual({ output: input + '\n', count: 2, offset: 0, earliest: 2000, latest: 9000 })
  })
  it('normalizes BOM, CRLF, blank-line separators, timing whitespace and final newline only', () => {
    const raw = '\uFEFF\r\n \t\r\n' + cue().replace(' --> ', '\t-->  ').replaceAll('\n', '\r\n') + '\r\n \t\r\n\r\n' + cue('00:00:01,000', '00:00:01,000', ' Other ', '02') + '\n\n \t'
    expect(shiftSrt(raw, ' \t+0000\r\n').output).toBe(cue() + '\n\n' + cue('00:00:01,000', '00:00:01,000', ' Other ', '02') + '\n')
  })
  it.each(['', ' \t\n\r\n', '\uFEFF'])('rejects empty source %j', input => reject(input, '0', 'empty'))
  it.each(['', '1.5', '1e3', '0x10', '1_000', '1,000', '١', '１', '--1', '+', '1 2', '86400001', '-86400001', '9'.repeat(199), '0'.repeat(201), '\u00a01', '1\uFEFF'])('rejects invalid/oversized offset %j', offset => reject(cue(), offset, 'offset'))
  it('accepts signed, padded offsets and exact offset input length', () => {
    expect(shiftSrt(cue(), '-0000').offset).toBe(0)
    expect(shiftSrt(cue(), '0'.repeat(199) + '1').offset).toBe(1)
    expect(shiftSrt(cue(), ' '.repeat(199) + '0').offset).toBe(0)
  })
  it.each([
    cue().replace('00:00:02,000', '00:60:02,000'), cue().replace('00:00:04,500', '00:00:60,500'),
    cue().replace('00:00:02,000', '100:00:02,000'), cue().replace('00:00:02,000', '0:00:02,000'),
    cue().replace(',000', '.000'), cue().replace(',000', ',00'), cue().replace('-->', '→'),
    cue().replace(' --> ', '-->'), cue().replace(' --> ', ' --> X1:0 '),
    cue().replace('1\n', '0\n'), cue().replace('1\n', '000\n'), cue().replace('1\n', '-1\n'),
    cue().replace('1\n', '1234567890\n'), cue().replace('1\n', '١\n'), cue().replace('1\n', ' 1\n'),
    cue().split('\n').slice(0, 2).join('\n'), cue().replace('Text', ' \t'), 'WEBVTT\n\n' + cue(),
  ])('rejects unsupported or malformed cue %j', source => reject(source, '0', 'format', 1))
  it('reports block position rather than the original identifier', () => {
    reject(cue() + '\n\n' + cue('00:00:05,000', '00:00:04,000', 'Text', '99'), '0', 'order', 2)
    reject(cue() + '\n\ninvalid', '0', 'format', 2)
  })
  it.each(['\0', '\r', '\u000b', '\u007f', '\ud800', '\udc00'])('rejects control characters and lone surrogates %j', char => reject(cue(undefined, undefined, 'A' + char + 'B'), '0', 'characters'))
  it('accepts exactly 200,000 UTF-16 units and rejects 200,001 before processing', () => {
    const prefix = cue(undefined, undefined, '')
    expect(shiftSrt(prefix + '😀'.repeat(Math.floor((200000 - prefix.length) / 2)) + 'x'.repeat((200000 - prefix.length) % 2), '0').count).toBe(1)
    reject(prefix + 'x'.repeat(200001 - prefix.length), '0', 'length')
  })
  it('accepts 1,000 cues, rejects 1,001 and handles many physical blank lines', () => {
    expect(shiftSrt(Array(1000).fill(cue()).join('\n\n'), '0').count).toBe(1000)
    reject(Array(1001).fill(cue()).join('\n\n'), '0', 'count')
    expect(shiftSrt(cue() + '\n'.repeat(100000) + cue(), '0').count).toBe(2)
    reject('\n'.repeat(199999) + 'x', '0', 'format', 1)
  })
  it('round-trips 150 generated timelines and preserves duration under exact shifts', () => {
    fc.assert(fc.property(fc.integer({ min: 86400000, max: 260000000 }), fc.integer({ min: 0, max: 100000 }), fc.integer({ min: -86400000, max: 86400000 }), (start, duration, offset) => {
      const original = cue(srtTime(start), srtTime(start + duration), ' ✓ متن\n  preserved  ', '123456789')
      const result = shiftSrt(original, String(offset))
      expect(result.earliest).toBe(start + offset)
      expect(result.latest - result.earliest).toBe(duration)
      expect(shiftSrt(result.output, String(-offset)).output).toBe(original + '\n')
    }), { numRuns: 150 })
  })
})
