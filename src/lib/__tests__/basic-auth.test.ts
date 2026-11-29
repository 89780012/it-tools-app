import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { BasicAuthError, encodeBasicAuth, decodeBasicAuth, type BasicAuthField } from '../basic-auth'
function rejects(action: () => unknown, code: BasicAuthError['code'], field: BasicAuthField) {
  try { action(); expect.fail('Expected rejection') }
  catch (error) { expect(error).toBeInstanceOf(BasicAuthError); expect(error).toMatchObject({ code, field }) }
}
const headerFor = (text: string) => `Basic ${Buffer.from(text, 'utf8').toString('base64')}`
describe('HTTP Basic UTF-8 conversion', () => {
  it('matches the RFC 7617 Aladdin example in both directions', () => {
    const result = encodeBasicAuth('Aladdin', 'open sesame')
    expect(result.header).toBe('Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==')
    expect(decodeBasicAuth(result.header)).toEqual(result)
    expect(decodeBasicAuth(result.value)).toEqual(result)
  })
  it('preserves empty fields and splits only at the first colon', () => {
    expect(encodeBasicAuth('', '').value).toBe('Basic Og==')
    for (const [username, password] of [['', ''], ['', ':'], ['user', 'a:b:c'], ['user', '']]) {
      expect(decodeBasicAuth(headerFor(username + ':' + password))).toEqual(encodeBasicAuth(username, password))
    }
  })
  it('preserves spaces, case, decomposed Unicode and leading BOM code points', () => {
    for (const [username, password] of [[' User ', ' pass '], ['你好🌍', '🔑:é'], ['\ufeffe\u0301', 'é\ufeff']]) {
      const result = encodeBasicAuth(username, password)
      expect(result.value).toBe(headerFor(username + ':' + password))
      expect(decodeBasicAuth(result.header)).toEqual(result)
    }
    expect(encodeBasicAuth('e\u0301', '').value).not.toBe(encodeBasicAuth('é', '').value)
  })
  it('accepts case-insensitive scheme and exact header name with ASCII OWS', () => {
    expect(decodeBasicAuth('\t aUtHoRiZaTiOn:\t bAsIc \t Og== \t').value).toBe('Basic Og==')
  })
  it.each(['username', 'password'] as const)('enforces exact UTF-16 limits for %s', field => {
    for (const value of ['x'.repeat(4096), '中'.repeat(4096), '😀'.repeat(2048)]) {
      const result = encodeBasicAuth(field === 'username' ? value : '', field === 'password' ? value : '')
      expect(decodeBasicAuth(result.header)).toEqual(result)
      rejects(() => encodeBasicAuth(field === 'username' ? value + 'a' : '', field === 'password' ? value + 'a' : ''), 'limit', field)
    }
    rejects(() => decodeBasicAuth(headerFor(field === 'username' ? 'a'.repeat(4097) + ':' : ':' + 'a'.repeat(4097))), 'limit', 'header')
  })
  it('handles maximum multibyte credentials together', () => {
    const result = encodeBasicAuth('中'.repeat(4096), '文'.repeat(4096))
    expect(result.header.length).toBeLessThan(40000)
    expect(decodeBasicAuth(result.header)).toEqual(result)
  })
  it('enforces the exact total header limit including surrounding whitespace', () => {
    const value = 'Basic Og==', input = ' '.repeat(40000 - value.length) + value
    expect(decodeBasicAuth(input).username).toBe('')
    rejects(() => decodeBasicAuth(input + ' '), 'limit', 'header')
  })
  it('rejects username colons but preserves password colons', () => {
    rejects(() => encodeBasicAuth('a:b', 'c'), 'colon', 'username')
    expect(decodeBasicAuth(encodeBasicAuth('a', ':b:').header).password).toBe(':b:')
  })
  it('rejects every C0 control and DEL in both fields and on decode', () => {
    for (const cp of [...Array.from({ length: 32 }, (_, i) => i), 127]) for (const field of ['username', 'password'] as const) {
      const value = String.fromCharCode(cp)
      rejects(() => encodeBasicAuth(field === 'username' ? value : '', field === 'password' ? value : ''), 'control', field)
      rejects(() => decodeBasicAuth(headerFor(field === 'username' ? value + ':' : ':' + value)), 'control', 'header')
    }
  })
  it('rejects lone UTF-16 surrogates in either field', () => {
    for (const value of ['\ud800', '\udfff', 'a\ud800b', '\udc00\ud800']) for (const field of ['username', 'password'] as const) {
      rejects(() => encodeBasicAuth(field === 'username' ? value : '', field === 'password' ? value : ''), 'unicode', field)
    }
  })
  it.each(['', 'Og==', 'Bearer Og==', 'Basic', 'Basic ', 'Authorization : Basic Og==', 'Proxy-Authorization: Basic Og==', 'Basic Og==, Basic Og==', 'Basic Og==\n', 'Basic Og==\r\n', 'Basic\nOg==', '\u00a0Basic Og==', 'Basic Og-_', 'Basic O g==', 'Basic Og==\0'])('rejects invalid header syntax %j', value => rejects(() => decodeBasicAuth(value), 'syntax', 'header'))
  it.each(['O', 'Og', 'Og=', 'Og===', 'Oh==', 'Ojp=', 'Og======', 'Og==Og=='])('rejects malformed or noncanonical Base64 %s', token => {
    // Excess or internal padding fails the header grammar before Base64 validation.
    rejects(() => decodeBasicAuth('Basic ' + token), token.includes('===') || token === 'Og==Og==' ? 'syntax' : 'base64', 'header')
  })
  it.each([Buffer.from([0xff, 0x3a]), Buffer.from([0xc0, 0xaf, 0x3a]), Buffer.from([0xed, 0xa0, 0x80, 0x3a]), Buffer.from([0x61, 0x3a, 0xc3])])('rejects invalid UTF-8 bytes %j', bytes => rejects(() => decodeBasicAuth('Basic ' + bytes.toString('base64')), 'utf8', 'header'))
  it('requires the decoded separator instead of treating all bytes as a username', () => {
    rejects(() => decodeBasicAuth(headerFor('username')), 'separator', 'header')
  })
  it('agrees with independent Node UTF-8/Base64 encoding over random Unicode scalars', () => {
    const scalar = fc.integer({ min: 32, max: 0x10ffff }).filter(cp => cp !== 127 && (cp < 0xd800 || cp > 0xdfff))
    const string = (user: boolean) => fc.array(user ? scalar.filter(cp => cp !== 58) : scalar, { maxLength: 80 }).map(points => String.fromCodePoint(...points))
    fc.assert(fc.property(string(true), string(false), (username, password) => {
      const result = encodeBasicAuth(username, password)
      expect(result.value).toBe(headerFor(username + ':' + password))
      expect(decodeBasicAuth(result.header)).toEqual(result)
    }), { numRuns: 200 })
  })
})
