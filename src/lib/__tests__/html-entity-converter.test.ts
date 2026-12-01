import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { convertHtmlEntities as convert, HtmlEntityError, HTML_ENTITY_MAX_INPUT } from '../html-entity-converter'

function error(input: string, code: string, position = 0, mode: 'encode' | 'decode' = 'decode') {
  try { convert(input, mode); expect.unreachable('Expected invalid input') }
  catch (caught) { expect(caught).toBeInstanceOf(HtmlEntityError); expect(caught).toMatchObject({ code, position }) }
}

describe('HTML entity conversion', () => {
  it('escapes all five syntax characters while preserving Unicode and whitespace', () => {
    expect(convert('<a title="é">\'&😀\t\r\n</a>', 'encode')).toBe('&lt;a title=&quot;é&quot;&gt;&apos;&amp;😀\t\r\n&lt;/a&gt;')
    expect(convert('&amp;', 'encode')).toBe('&amp;amp;')
  })
  it('decodes named, decimal, hex, astral and two-code-point references', () => {
    expect(convert('&lt;&gt;&quot;&apos;&amp;&copy;&#169;&#xA9;&#X1f600;&NotEqualTilde;', 'decode')).toBe('<>"\'&©©©😀≂\u0338')
  })
  it('decodes once, preserving surrounding text, whitespace and a literal BOM', () => {
    expect(convert('\ufeff \t&amp;lt;\r\n&#38;amp; end', 'decode')).toBe('\ufeff \t&lt;\r\n&amp; end')
    expect(convert('HTML <b>é</b>', 'decode')).toBe('HTML <b>é</b>')
  })
  it('applies HTML legacy numeric mappings and accepts noncharacters', () => {
    expect(convert('&#128;&#x82;&#x9F;&#x81;', 'decode')).toBe('€‚Ÿ\u0081')
    expect(convert('&#1;&#xD7FF;&#xE000;&#xFFFF;&#x10FFFF;', 'decode')).toBe('\x01\ud7ff\ue000\uffff' + String.fromCodePoint(0x10ffff))
    expect(convert('&#00000065;&#x00041;', 'decode')).toBe('AA')
  })
  it('accepts empty inputs and exact size limits in both directions', () => {
    for (const mode of ['encode', 'decode'] as const) {
      expect(convert('', mode)).toBe('')
      expect(convert('a'.repeat(HTML_ENTITY_MAX_INPUT), mode)).toHaveLength(HTML_ENTITY_MAX_INPUT)
      error('a'.repeat(HTML_ENTITY_MAX_INPUT + 1), 'length', 0, mode)
    }
    expect(convert('"'.repeat(100000), 'encode')).toBe('&quot;'.repeat(100000))
    expect(convert('&amp;'.repeat(20000), 'decode')).toBe('&'.repeat(20000))
  })
  it.each(['&', '&amp', '&AMP', '&unknown;', '&Copy;', '&amp ;', '&;', '&1;', '&#;', '&#x;', '&#-1;', '&#1.5;', '&#xGG;', '&&amp;'])('rejects malformed or unknown reference %s', input => error(input, 'reference', 1))
  it.each(['&#0;', '&#x0;', '&#55296;', '&#xDFFF;', '&#1114112;', '&#x110000;', '&#' + '9'.repeat(500) + ';'])('rejects invalid numeric scalar %s', input => error(input, 'numeric', 1))
  it.each(['\0', '\ud800', '\udfff'])('rejects invalid raw Unicode %j in either direction', input => {
    for (const mode of ['encode', 'decode'] as const) error('😀' + input, 'unicode', 3, mode)
  })
  it('reports one-based original UTF-16 offsets after valid references and astral text', () => {
    error('😀&amp;\n&bad;', 'reference', 9)
    error('&lt;&#0;', 'numeric', 5)
  })
  it('round trips arbitrary valid non-null Unicode text without loss', () => {
    const scalar = fc.integer({ min: 1, max: 0x10ffff }).filter(n => n < 0xd800 || n > 0xdfff)
    fc.assert(fc.property(fc.array(scalar, { maxLength: 200 }), points => {
      const text = String.fromCodePoint(...points) + '&<>"\''
      expect(convert(convert(text, 'encode'), 'decode')).toBe(text)
    }), { seed: 155, numRuns: 300 })
  })
})
