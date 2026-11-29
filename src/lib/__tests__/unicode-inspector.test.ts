import { describe, expect, it } from 'vitest'
import { inspectUnicode, UnicodeInspectionError, unicodeReport } from '../unicode-inspector'

function fails(input: string, code: string) {
  try { inspectUnicode(input); throw new Error('Expected rejection') }
  catch (error) { expect(error).toBeInstanceOf(UnicodeInspectionError); expect((error as UnicodeInspectionError).code).toBe(code) }
}
describe('Unicode inspection', () => {
  it('reports exact scalar values, UTF-8, UTF-16 units and offsets for BMP and supplementary characters', () => {
    const result = inspectUnicode('Aé中😀')
    expect(result).toMatchObject({ codePoints: 4, codeUnits: 5, bytes: 10 })
    expect(result.rows).toEqual([
      { index: 1, offset: 0, display: 'A', codePoint: 'U+0041', decimal: 65, utf8: '41', utf16: '0041', kind: 'letter' },
      { index: 2, offset: 1, display: 'é', codePoint: 'U+00E9', decimal: 233, utf8: 'C3 A9', utf16: '00E9', kind: 'letter' },
      { index: 3, offset: 2, display: '中', codePoint: 'U+4E2D', decimal: 20013, utf8: 'E4 B8 AD', utf16: '4E2D', kind: 'letter' },
      { index: 4, offset: 3, display: '😀', codePoint: 'U+1F600', decimal: 128512, utf8: 'F0 9F 98 80', utf16: 'D83D DE00', kind: 'symbol' },
    ])
  })
  it('does not normalize composed or decomposed forms', () => {
    const result = inspectUnicode('ée\u0301')
    expect(result.rows.map(row => row.codePoint)).toEqual(['U+00E9', 'U+0065', 'U+0301'])
    expect(result.rows[2]).toMatchObject({ display: '\\u{0301}', kind: 'mark', utf8: 'CC 81' })
  })
  it('preserves emoji sequence scalars and offsets without claiming grapheme counts', () => {
    const result = inspectUnicode('👩\u200D💻')
    expect(result).toMatchObject({ codePoints: 3, codeUnits: 5, bytes: 11 })
    expect(result.rows.map(row => row.offset)).toEqual([0, 2, 3])
    expect(result.rows[1]).toMatchObject({ kind: 'format', display: '\\u{200D}' })
  })
  it('makes all whitespace, control and direction controls visible without trimming', () => {
    const result = inspectUnicode(' \t\r\n\0\u00A0\u200B\u202E\u2066')
    expect(result.codePoints).toBe(9)
    expect(result.rows.map(row => row.display)).toEqual(['\\u{0020}', '\\u{0009}', '\\u{000D}', '\\u{000A}', '\\u{0000}', '\\u{00A0}', '\\u{200B}', '\\u{202E}', '\\u{2066}'])
    expect(result.rows.map(row => row.kind)).toEqual(['separator', 'control', 'control', 'control', 'control', 'separator', 'format', 'format', 'format'])
  })
  it('escapes default-ignorable letters, variation selectors, private use and unassigned scalars', () => {
    const result = inspectUnicode('\u3164\uFE0F\uE000\u0378')
    expect(result.rows.map(row => row.display)).toEqual(['\\u{3164}', '\\u{FE0F}', '\\u{E000}', '\\u{0378}'])
  })
  it.each([['a','letter'], ['\u0301','mark'], ['٣','number'], ['!','punctuation'], ['€','symbol'], ['\u2028','separator'], ['\u007F','control'], ['\u200E','format'], ['\uE000','other']])('classifies %j as %s', (input, kind) => {
    expect(inspectUnicode(input).rows[0].kind).toBe(kind)
  })
  it('handles valid edge scalars without adding a BOM or replacement character', () => {
    const result = inspectUnicode('\uD7FF\uE000\u{10FFFF}')
    expect(result.rows.map(row => row.utf8)).toEqual(['ED 9F BF', 'EE 80 80', 'F4 8F BF BF'])
    expect(inspectUnicode('\uFEFF').rows[0]).toMatchObject({ utf8: 'EF BB BF', display: '\\u{FEFF}' })
  })
  it.each(['\uD800', '\uDFFF', 'a\uDBFFz', '\uDC00\uD800', '\uD800\uD800'])('rejects unpaired surrogates %j', input => fails(input, 'surrogate'))
  it('accepts whitespace-only input and rejects absent input', () => {
    fails('', 'required')
    expect(inspectUnicode(' \n').codePoints).toBe(2)
  })
  it('accepts both exact length boundaries and rejects over-limit inputs', () => {
    expect(inspectUnicode('a'.repeat(2000))).toMatchObject({ codePoints: 2000, codeUnits: 2000, bytes: 2000 })
    expect(inspectUnicode('😀'.repeat(2000))).toMatchObject({ codePoints: 2000, codeUnits: 4000, bytes: 8000 })
    fails('a'.repeat(2001), 'limit'); fails('😀'.repeat(2001), 'limit'); fails('a'.repeat(4001), 'limit')
  })
  it('exports every row with localized headers/categories and no embedded tabs or newlines', () => {
    const result = inspectUnicode('a\t\n\u202E' + 'x'.repeat(60))
    const report = unicodeReport(result, key => `本地化:${key}`)
    const lines = report.split('\n')
    expect(lines).toHaveLength(result.codePoints + 1)
    expect(lines.every(line => line.split('\t').length === 8)).toBe(true)
    expect(lines[0]).toContain('本地化:columns.codePoint')
    expect(lines[2]).toContain('\\u{0009}')
    expect(report).not.toContain('\u202E')
    expect(lines.at(-1)).toContain('本地化:kinds.letter')
  })
  it('round-trips a deterministic set of scalar encodings against platform byte decoding', () => {
    let seed = 134
    for (let i = 0; i < 300; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const scalar = seed % 0x110000
      if (scalar >= 0xD800 && scalar <= 0xDFFF) continue
      const input = String.fromCodePoint(scalar), row = inspectUnicode(input).rows[0]
      const bytes = Uint8Array.from(row.utf8.split(' '), byte => parseInt(byte, 16))
      expect(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)).toBe(input)
      expect(String.fromCharCode(...row.utf16.split(' ').map(unit => parseInt(unit, 16)))).toBe(input)
      expect(row.decimal).toBe(scalar)
    }
  })
})
