import { describe, expect, it } from 'vitest'
import { buildCssUnicodeRange, MAX_RANGE_LIST_LENGTH, MAX_SAMPLE_LENGTH } from '../css-unicode-range'

describe('CSS unicode-range generation', () => {
  it('unions sample code points and CSS ranges, sorting and merging overlaps and neighbors', () => {
    expect(buildCssUnicodeRange('EC🙂AA', ' u+0044 ,\r\n U+41-43 , U+0043, U+00E?, U+00F0 ')).toEqual({
      declaration: 'unicode-range: U+41-45, U+E0-F0, U+1F642;',
      codePoints: 23,
      rangeCount: 3,
    })
  })

  it('preserves decomposed text and counts the code points in emoji sequences', () => {
    expect(buildCssUnicodeRange('é e\u0301👩‍💻', '')).toEqual({
      declaration: 'unicode-range: U+20, U+65, U+E9, U+301, U+200D, U+1F469, U+1F4BB;',
      codePoints: 7,
      rangeCount: 7,
    })
  })

  it('only drops Unicode whitespace from sample text when requested', () => {
    expect(buildCssUnicodeRange('\t\n\r \u00A0\u2003\u200B', 'U+20', true)).toEqual({
      declaration: 'unicode-range: U+20, U+200B;',
      codePoints: 2,
      rangeCount: 2,
    })
    expect(buildCssUnicodeRange(' \u00A0', '')).toMatchObject({ codePoints: 2 })
  })

  it('supports range-only input and counts the full Unicode domain without expanding it', () => {
    expect(buildCssUnicodeRange('', 'U+?????, U+10????, U+10FFFF')).toEqual({
      declaration: 'unicode-range: U+0-10FFFF;',
      codePoints: 1_114_112,
      rangeCount: 1,
    })
  })

  it.each([
    'U+5A-41', 'U+110000', 'U+1?????', 'U+0000000', 'U+???????',
    'U+4?F', 'U+4??-4FF', 'U+41 - 5A', 'U+41- U+5A', 'U+41;',
    'unicode-range: U+41', 'U+41\u00A0', 'U+41\u2028', 'U+FFＦＦ', '',
  ])('identifies malformed range %j by list position and returns no partial result', range => {
    expect(buildCssUnicodeRange('A', 'U+20, ' + range)).toEqual({
      error: { field: 'ranges', code: 'invalidRange', item: 2 },
    })
  })

  it('rejects an unpaired surrogate and an empty result', () => {
    expect(buildCssUnicodeRange('ok\uD800', 'U+41')).toEqual({
      error: { field: 'sample', code: 'invalidText' },
    })
    expect(buildCssUnicodeRange('\t \u3000', '  ', true)).toEqual({
      error: { field: 'sample', code: 'empty' },
    })
  })

  it('checks both UTF-16 input limits at and just above the boundary', () => {
    const sample = '🙂'.repeat(MAX_SAMPLE_LENGTH / 2)
    const list = 'U+41'.padEnd(MAX_RANGE_LIST_LENGTH, ' ')
    expect(buildCssUnicodeRange(sample, list)).toMatchObject({ codePoints: 2 })
    expect(buildCssUnicodeRange(sample + 'a', '')).toEqual({
      error: { field: 'sample', code: 'sampleTooLong' },
    })
    expect(buildCssUnicodeRange('', list + ' ')).toEqual({
      error: { field: 'ranges', code: 'listTooLong' },
    })
  })
})
