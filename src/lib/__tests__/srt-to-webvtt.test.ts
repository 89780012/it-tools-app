import { describe, expect, it } from 'vitest'
import { SRT_MAX_CUES, SRT_MAX_LENGTH } from '../srt'
import { srtToWebVtt } from '../srt-to-webvtt'

const cue = (text = '字幕 🌍', start = '00:00:00,000', end = '00:00:02,000') =>
  `17\n${start} --> ${end}\n${text}`

describe('SRT to WebVTT', () => {
  it('normalizes BOM and CRLF and escapes markup, references and cue delimiters as literal text', () => {
    const source = '\uFEFF\r\n' + cue('<i>字幕 🌍</i> &amp; -->\n  next').replaceAll('\n', '\r\n') + '\r\n'
    expect(srtToWebVtt(source)).toEqual({
      output: 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n&lt;i&gt;字幕 🌍&lt;/i&gt; &amp;amp; --&gt;\n  next\n',
      count: 1,
    })
  })

  it('sorts by start time without moving overlapping cues or breaking start-time ties', () => {
    const late = cue('late', '99:59:59,998', '99:59:59,999')
    const first = cue('first')
    const sameStart = cue('same start', '00:00:00,000', '00:00:00,001')
    const overlap = cue('overlap', '00:00:01,500', '00:00:10,001')
    expect(srtToWebVtt([late, first, sameStart, overlap].join('\n\n')).output).toBe([
      'WEBVTT',
      '00:00:00.000 --> 00:00:02.000\nfirst',
      '00:00:00.000 --> 00:00:00.001\nsame start',
      '00:00:01.500 --> 00:00:10.001\noverlap',
      '99:59:59.998 --> 99:59:59.999\nlate',
    ].join('\n\n') + '\n')
  })

  it.each([
    ['\uFEFF\r\n \t', 'empty', 0],
    [cue('nul\u0000'), 'characters', 0],
    [cue('surrogate\uD800'), 'characters', 0],
    [cue().replace('17', '0'), 'format', 1],
    [cue().replace('02,000\n', '02,000 X1:10 X2:20\n'), 'format', 1],
    [cue('', '00:00:00,000', '00:00:03,000'), 'format', 1],
    [cue('bad', '00:60:00,000'), 'format', 1],
    [cue('bad', '00:00:04,000'), 'order', 1],
    [cue() + '\n\n' + cue('zero', '00:00:02,000'), 'order', 2],
  ])('rejects unsupported input (%j) with %s', (input, code, ordinal) => {
    expect(() => srtToWebVtt(input)).toThrow(expect.objectContaining({ code, cue: ordinal }))
  })

  it('accepts exactly the size and cue limits and rejects one past each limit', () => {
    const maxLengthInput = cue('x'.repeat(SRT_MAX_LENGTH - cue('').length))
    expect(srtToWebVtt(maxLengthInput).count).toBe(1)
    expect(() => srtToWebVtt(maxLengthInput + 'x')).toThrow(expect.objectContaining({ code: 'length' }))
    const maxCuesInput = Array.from({ length: SRT_MAX_CUES }, () => cue()).join('\n\n')
    expect(srtToWebVtt(maxCuesInput).count).toBe(SRT_MAX_CUES)
    expect(() => srtToWebVtt(maxCuesInput + '\n\n' + cue())).toThrow(expect.objectContaining({ code: 'count' }))
  })
})
