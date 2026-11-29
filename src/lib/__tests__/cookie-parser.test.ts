import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { CookieParseError, parseCookieHeader } from '../cookie-parser'
function rejects(input: string, code: CookieParseError['code'], index = 0) {
  try { parseCookieHeader(input); expect.fail('Expected rejection') }
  catch (error) { expect(error).toBeInstanceOf(CookieParseError); expect(error).toMatchObject({ code, index }) }
}
describe('request Cookie parsing', () => {
  it('parses the RFC 6265 request example and normalizes separators', () => {
    expect(parseCookieHeader('SID=31d4d96e407aad42; lang=en-US')).toEqual({
      pairs: [{ name: 'SID', value: '31d4d96e407aad42', quoted: false }, { name: 'lang', value: 'en-US', quoted: false }],
      duplicateNames: [], header: 'Cookie: SID=31d4d96e407aad42; lang=en-US',
    })
  })
  it('allows case-insensitive header names and ASCII boundary OWS only', () => {
    const result = parseCookieHeader(' \tcOoKiE:\t a=b\t;\tc=d \t')
    expect(result.header).toBe('Cookie: a=b; c=d')
    expect(parseCookieHeader('a= \t').pairs[0].value).toBe('')
  })
  it('preserves empty, quoted, equals, percent and plus values without decoding', () => {
    expect(parseCookieHeader('a=; b=""; c="x=y=="; d=%ZZ+%20').pairs).toEqual([
      { name: 'a', value: '', quoted: false }, { name: 'b', value: '', quoted: true },
      { name: 'c', value: 'x=y==', quoted: true }, { name: 'd', value: '%ZZ+%20', quoted: false },
    ])
  })
  it('retains duplicate order and case rather than collapsing into a JSON object', () => {
    const result = parseCookieHeader('a=1; A=2; a=3; a=4; A=5; b=6')
    expect(result.pairs.map(pair => pair.value)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(result.duplicateNames).toEqual(['a', 'A'])
  })
  it('treats prototype names and attribute-like cookie names as plain data', () => {
    const result = parseCookieHeader('__proto__=one; constructor=two; Path=/; Secure=1')
    expect(result.pairs).toHaveLength(4)
    expect(Object.prototype).not.toHaveProperty('one')
    expect(result.duplicateNames).toEqual([])
  })
  it('accepts every allowed cookie-octet in quoted and unquoted forms', () => {
    for (let cp = 0x21; cp <= 0x7e; cp++) {
      const char = String.fromCharCode(cp)
      if ('",;\\'.includes(char)) continue
      for (const value of [char, '"' + char + '"']) expect(parseCookieHeader('a=' + value).pairs[0].value).toBe(char)
    }
  })
  it('accepts HTTP token punctuation in names', () => {
    const name = "!#$%&'*+-.^_`|~09AZaz"
    expect(parseCookieHeader(name + '=x').pairs[0].name).toBe(name)
  })
  it('enforces the inclusive total length before parsing', () => {
    const input = 'Cookie: a=' + 'x'.repeat(16374)
    expect(input.length).toBe(16384)
    expect(parseCookieHeader(input).pairs[0].value).toHaveLength(16374)
    rejects(input + 'x', 'limit')
  })
  it('handles long boundary whitespace and rejects long internal whitespace', () => {
    expect(parseCookieHeader(' '.repeat(8000) + 'a=b' + '\t'.repeat(8381)).header).toBe('Cookie: a=b')
    rejects('a' + ' '.repeat(16380) + '=b', 'name', 1)
    rejects('a=' + ' '.repeat(16380) + 'b', 'value', 1)
  })
  it('enforces an inclusive 100-pair limit, including repeated names', () => {
    expect(parseCookieHeader(Array(100).fill('a=b').join(';')).pairs).toHaveLength(100)
    rejects(Array(101).fill('a=b').join(';'), 'count')
  })
  it.each(['', ' \t', 'Cookie:', ' cookie: \t'])('rejects empty input %j', input => rejects(input, 'empty'))
  it.each(['a=b\n', 'Cookie: a=b\r\n', 'a=é', 'a=\u00a0', 'a=中', 'a=😀', 'a=\0', 'a=\x7f', '\ufeffa=b'])('rejects non-ASCII or controls %j', input => rejects(input, 'characters'))
  it('rejects all controls other than tab', () => {
    for (let cp = 0; cp < 32; cp++) if (cp !== 9) rejects('a=' + String.fromCharCode(cp), 'characters')
  })
  it.each(['a', ';a=b', 'a=b;', 'a=b;;c=d', 'a=b; HttpOnly'])('rejects missing or empty members %j', input => rejects(input, 'pair', input.startsWith(';') || input === 'a' ? 1 : 2))
  it.each(['=x', 'a b=x', 'a =x', 'a\tb=x', 'Set-Cookie: a=b', 'Cookie : a=b', 'a/b=x', 'a:b=x', '"a"=x'])('rejects invalid names %j', input => rejects(input, 'name', 1))
  it.each(['a= b', 'a="b c"', 'a=b\tc', 'a=b,c', 'a=b, c=d', 'a="x', 'a=x"', 'a="x"x', 'a="x\\y"', 'a=\\x', 'a="""'])('rejects invalid values %j', input => rejects(input, 'value', 1))
  it('points to the failing pair and returns no partial success', () => rejects('a=b; c=d; bad', 'pair', 3))
  it('round-trips random valid pairs and their duplicate names', () => {
    const chars = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&\'*+-.^_`|~']
    const name = fc.array(fc.constantFrom(...chars), { minLength: 1, maxLength: 20 }).map(a => a.join(''))
    const valueChars = Array.from({ length: 94 }, (_, i) => String.fromCharCode(i + 33)).filter(c => !'",;\\'.includes(c))
    const value = fc.array(fc.constantFrom(...valueChars), { maxLength: 40 }).map(a => a.join(''))
    fc.assert(fc.property(fc.array(fc.record({ name, value, quoted: fc.boolean() }), { minLength: 1, maxLength: 30 }), pairs => {
      const input = pairs.map(p => p.name + '=' + (p.quoted ? '"' + p.value + '"' : p.value)).join(';\t')
      const result = parseCookieHeader(input)
      expect(result.pairs).toEqual(pairs)
      expect(parseCookieHeader(result.header)).toEqual(result)
      expect(result.duplicateNames).toEqual([...new Set(pairs.map(p => p.name))].filter(name => pairs.filter(p => p.name === name).length > 1))
    }), { numRuns: 200 })
  })
})
