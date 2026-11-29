import { describe, it, expect } from 'vitest'
import { domainToASCII, domainToUnicode } from 'node:url'
import fc from 'fast-check'
import { convertIdn, IdnError, type IdnErrorCode } from '../idn'

function fails(input: string, code: IdnErrorCode) {
  try { convertIdn(input); expect.fail('Expected validation to fail') }
  catch (error) { expect(error).toBeInstanceOf(IdnError); expect((error as IdnError).code).toBe(code) }
}

describe('IDN domain conversion', () => {
  it.each([
    ['bücher.de', 'xn--bcher-kva.de', 'bücher.de'],
    ['www.例え.テスト', 'www.xn--r8jz45g.xn--zckzah', 'www.例え.テスト'],
    ['faß.de', 'xn--fa-hia.de', 'faß.de'],
    ['💩.la', 'xn--ls8h.la', '💩.la'],
    ['mañana.com', 'xn--maana-pta.com', 'mañana.com'],
    ['XN--BCHER-KVA.DE.', 'xn--bcher-kva.de.', 'bücher.de.'],
    [' ＥＸＡＭＰＬＥ。ＣＯＭ ', 'example.com', 'example.com'],
    ['e\u0301.example', 'xn--9ca.example', 'é.example'],
    ['localhost', 'localhost', 'localhost'],
    ['a-b.123a', 'a-b.123a', 'a-b.123a'],
  ])('converts %s to known canonical forms', (source, ascii, unicode) => {
    const result = convertIdn(source)
    expect(result.ascii).toBe(ascii); expect(result.unicode).toBe(unicode)
    expect(convertIdn(ascii)).toEqual(result)
    expect(convertIdn(unicode)).toEqual(result)
    expect(result.bytes).toBe(ascii.replace(/\.$/, '').length)
  })

  it.each(['مثال.إختبار', 'उदाहरण.भारत', '실례.테스트', 'παράδειγμα.δοκιμή', 'пример.испытание', '例子.测试', 'שלום.ישראל'])('agrees with the Node IDNA decoder for %s', source => {
    const result = convertIdn(source)
    expect(result.ascii).toBe(domainToASCII(source))
    expect(result.unicode).toBe(domainToUnicode(result.ascii))
    expect(convertIdn(result.unicode)).toEqual(result)
  })

  it('inspects each label and excludes only the root dot from length', () => {
    expect(convertIdn('www.bücher.de.')).toEqual({
      ascii: 'www.xn--bcher-kva.de.', unicode: 'www.bücher.de.', bytes: 20, trailingDot: true,
      labels: [{ascii:'www',unicode:'www',bytes:3},{ascii:'xn--bcher-kva',unicode:'bücher',bytes:13},{ascii:'de',unicode:'de',bytes:2}],
    })
  })

  it('decodes varied valid names against an independent platform decoder', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom('a','b','ü','é','ß','中','例','λ','σ','ς','😀'), {minLength:1,maxLength:20}), chars => {
      const source = chars.join('') + '.example'
      const expected = domainToASCII(source)
      expect(expected).not.toBe('')
      const result = convertIdn(source)
      expect(result.ascii).toBe(expected)
      expect(result.unicode).toBe(domainToUnicode(expected))
      expect(convertIdn(result.ascii)).toEqual(result)
    }), {numRuns:200})
  })

  it.each(['', ' \t\n '])('rejects empty input %j', source => fails(source,'empty'))
  it.each(['https://example.com', 'example.com:443', 'a/b', 'a\\b', 'a@b', 'a?b', 'a#b', '%65xample.com', '[::1]', '*.example.com', 'a b.com', 'a\tb.com', 'a\nb.com', 'a\u0000b.com', 'a\u007fb.com', '\ud800.example', '\udc00.example'])('rejects domain-only syntax violation %j', source => {
    // Wildcards reach the DNS label policy rather than URL syntax validation.
    fails(source, source.startsWith('*') ? 'label' : 'format')
  })
  it.each(['xn--.com', 'xn--a.com', 'xn--abc-.com', 'xn--zzzzzzzzzzzzzzzzzzzzzzzzzzzz.com', 'a\u200db.com', '\u0301a.com'])('rejects invalid IDNA/Punycode %j', source => fails(source,'idna'))
  it.each(['127.0.0.1', '127.1', '2130706433', '0x7f000001', '0177.0.0.1', '１２７。０。０。１'])('rejects IP form %s', source => fails(source,'ip'))
  it.each(['.', '.example', 'a..com', 'a.com..', '-a.com', 'a-.com', 'a_b.com', '\u00ad.com'])('rejects invalid mapped DNS label %j', source => fails(source,'label'))

  it('enforces label length after encoding, including Punycode expansion', () => {
    expect(convertIdn('a'.repeat(63)+'.com').labels[0].bytes).toBe(63)
    fails('a'.repeat(64)+'.com','labelLength')
    expect(convertIdn('ü'.repeat(57)+'.com').labels[0].bytes).toBe(63)
    fails('ü'.repeat(58)+'.com','labelLength')
  })
  it('accepts exactly 253 ASCII bytes and a separate optional root dot', () => {
    const domain = ['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(61)].join('.')
    expect(convertIdn(domain).bytes).toBe(253)
    expect(convertIdn(domain+'.').bytes).toBe(253)
    fails(domain+'d','domainLength')
    expect(convertIdn(Array(127).fill('a').join('.')).labels).toHaveLength(127)
  })
  it('checks the raw input limit before trim or parsing', () => {
    expect(convertIdn('a'+' '.repeat(4095)).ascii).toBe('a')
    fails('a'+' '.repeat(4096),'limit')
    fails('x'.repeat(4097),'limit')
  })
})
