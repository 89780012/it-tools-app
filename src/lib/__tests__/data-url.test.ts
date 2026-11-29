import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { inspectDataUrl, DataUrlError, type DataUrlErrorCode } from '../data-url'

function rejects(input: string, code: DataUrlErrorCode) {
  expect(() => inspectDataUrl(input)).toThrow(DataUrlError)
  try { inspectDataUrl(input) } catch (error) { expect(error).toMatchObject({ code }) }
}
describe('strict Data URL byte inspection', () => {
  it('decodes the UTF-8 example and explicit metadata', () => {
    const result = inspectDataUrl('data:text/plain;charset=utf-8;base64,5L2g5aW9IPCfjI0=')
    expect(result).toMatchObject({ mediaType: 'text/plain', omittedType: false, charset: 'utf-8',
      parameters: [{ name: 'charset', value: 'utf-8' }], encoding: 'base64', utf8: '你好 🌍',
      hex: 'e4 bd a0 e5 a5 bd 20 f0 9f 8c 8d', base64: '5L2g5aW9IPCfjI0=' })
    expect(result.bytes).toHaveLength(11)
  })
  it('applies defaults only when media type is omitted', () => {
    expect(inspectDataUrl('data:,hello')).toMatchObject({ mediaType: 'text/plain', omittedType: true, charset: 'US-ASCII', parameters: [] })
    expect(inspectDataUrl('data:;charset=utf-8,a')).toMatchObject({ charset: 'utf-8' })
    expect(inspectDataUrl('data:text/plain,a').charset).toBeNull()
  })
  it('preserves case-sensitive values, raw commas, plus and exact bytes', () => {
    const result = inspectDataUrl('DATA:Text/Plain;Name=a%3Bb%3Dc%2C%22;CHARSET=UTF-8;BASE64,SGVsbG8%3D')
    expect(result).toMatchObject({ mediaType: 'text/plain', charset: 'UTF-8', utf8: 'Hello',
      parameters: [{ name: 'name', value: 'a;b=c,"' }, { name: 'charset', value: 'UTF-8' }] })
    expect(inspectDataUrl('data:,a+b,c%23%25%00%0D%0A').utf8).toBe('a+b,c#%\0\r\n')
  })
  it('accepts escaped metadata tokens', () => {
    expect(inspectDataUrl('data:%74ext/plain;char%73et=utf-8,ok')).toMatchObject({ mediaType: 'text/plain', charset: 'utf-8' })
  })
  it.each(['data:,', 'data:;base64,', 'data:application/octet-stream;base64,'])('accepts empty payload %s', source => {
    expect(inspectDataUrl(source)).toMatchObject({ utf8: '', hex: '', base64: '' })
    expect(inspectDataUrl(source).bytes.length).toBe(0)
  })
  it('accepts binary independently of charset and never replaces invalid UTF-8', () => {
    const result = inspectDataUrl('data:;charset=windows-1252,%FF%FE%80')
    expect(result).toMatchObject({ charset: 'windows-1252', utf8: null, hex: 'ff fe 80', base64: '//6A' })
    expect([...result.bytes]).toEqual([255, 254, 128])
    expect(inspectDataUrl('data:,%ED%A0%80').utf8).toBeNull()
    expect(inspectDataUrl('data:,%EF%BB%BFA').utf8).toBe('\ufeffA')
  })
  it.each([
    ['', 'required'], ['https://example.org', 'scheme'], [' data:,a', 'scheme'], ['data:a', 'comma'],
    ['data:,a b', 'characters'], ['data:,你好', 'characters'], ['data:,a#b', 'characters'],
    ['data:,a\nb', 'characters'], ['data:,a\tb', 'characters'], ['data:,a ', 'characters'],
    ['data:,<script>', 'characters'], ['data:,a[b]', 'characters'],
    ['data:,%', 'escape'], ['data:,%0', 'escape'], ['data:,%GG', 'escape'],
    ['data:text/%GG,a', 'escape'], ['data:;x=%GG,a', 'escape'],
    ['data:text,a', 'metadata'], ['data:a/b/c,a', 'metadata'], ['data:/plain,a', 'metadata'],
    ['data:%FF/plain,a', 'metadata'], ['data:;foo,a', 'metadata'], ['data:;x=,a', 'metadata'],
    ['data:;x=%FF,a', 'metadata'], ['data:;x=%00,a', 'metadata'], ['data:;x=%7F,a', 'metadata'],
    ['data:;x=a;X=b,a', 'metadata'], ['data:;charset=a;char%73et=b,a', 'metadata'],
    ['data:;base64;x=a,YQ==', 'metadata'], ['data:;base64;base64,YQ==', 'metadata'],
    ['data:;base64,YQ', 'base64'], ['data:;base64,YQ=', 'base64'], ['data:;base64,YR==', 'base64'],
    ['data:;base64,AAB=', 'base64'], ['data:;base64,____', 'base64'], ['data:;base64,A===', 'base64'],
    ['data:;base64,AA%20=', 'base64'], ['data:;base64,%FF===', 'base64'],
  ] as [string, DataUrlErrorCode][])('rejects %j (%s)', rejects)
  it('bounds input before decoding; accepts the exact maximum', () => {
    expect(inspectDataUrl('data:,' + 'x'.repeat(199994)).bytes).toHaveLength(199994)
    rejects('data:,' + 'x'.repeat(199995), 'limit')
    expect(inspectDataUrl('data:;base64,' + 'AAAA'.repeat(49996)).bytes).toHaveLength(149988)
  })
  it('bounds metadata and parameter counts including encoded spelling', () => {
    expect(inspectDataUrl('data:;x=' + 'a'.repeat(2045) + ',').parameters[0].value).toHaveLength(2045)
    rejects('data:;x=' + 'a'.repeat(2046) + ',', 'limit')
    const parameters = Array.from({ length: 50 }, (_, i) => `;x${i}=a`).join('')
    expect(inspectDataUrl('data:' + parameters + ',').parameters).toHaveLength(50)
    rejects('data:' + parameters + ';last=a,', 'limit')
  })
  it('round-trips arbitrary byte payloads via independent Base64 and percent encoders', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 256 }), bytes => {
      const base64 = Buffer.from(bytes).toString('base64')
      const percent = Array.from(bytes, byte => '%' + byte.toString(16).padStart(2, '0')).join('')
      for (const source of ['data:;base64,' + base64, 'data:,' + percent]) {
        const result = inspectDataUrl(source)
        expect([...result.bytes]).toEqual([...bytes])
        expect(result.base64).toBe(base64)
        expect(result.hex.replaceAll(' ', '')).toBe(Buffer.from(bytes).toString('hex'))
      }
    }), { numRuns: 200 })
  })
})
