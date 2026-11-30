import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { convertAscii85 as convert, Ascii85Error } from '../ascii85-converter'
import vectors from './fixtures/ascii85.json'

describe('Adobe ASCII85', () => {
  it.each(vectors)('matches Python base64.a85encode reference: $hex', ({ hex, ascii85 }) => {
    expect(convert(hex, 'encode', 'hex')).toBe(ascii85)
    expect(convert(ascii85, 'decode', 'hex')).toBe(hex)
    expect(convert(ascii85.slice(2, -2), 'decode', 'hex')).toBe(hex)
  })
  it('round trips arbitrary binary data, including partial groups', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 1024 }), bytes => {
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
      expect(convert(convert(hex, 'encode', 'hex'), 'decode', 'hex')).toBe(hex)
    }), { seed: 151, numRuns: 250 })
  })
  it.each(['', 'Hello world!', '你好 🌍 مرحبًا', '\ufeffBOM', ' \t\r\n', '\0\0\0\0', 'e\u0301'])('preserves UTF-8 including whitespace and BOM: %j', text => {
    expect(convert(convert(text, 'encode', 'utf8'), 'decode', 'utf8')).toBe(text)
  })
  it('accepts ASCII whitespace, case-insensitive hexadecimal and empty data', () => {
    expect(convert('48 65\t6C\r6c\n6F\f20\v776F726c6421', 'encode', 'hex')).toBe('<~87cURD]j7BEbo80~>')
    expect(convert(' \t<~87cUR\nD]j7B\rEbo80~>\f', 'decode', 'utf8')).toBe('Hello world!')
    expect(convert(' \n', 'decode', 'hex')).toBe('')
    expect(convert('<~~>', 'decode', 'utf8')).toBe('')
    expect(convert('z!!', 'decode', 'hex')).toBe('0000000000')
    expect(convert('s8W-!', 'decode', 'hex')).toBe('ffffffff')
  })
  const invalid = [
    ['x'.repeat(100001), 'encode', 'utf8', 'length'],
    ['z'.repeat(100001), 'decode', 'hex', 'length'],
    ['\ud800', 'encode', 'utf8', 'unicode'], ['a\udc00b', 'encode', 'utf8', 'unicode'],
    ['0', 'encode', 'hex', 'hex'], ['0x00', 'encode', 'hex', 'hex'], ['gg', 'encode', 'hex', 'hex'], ['00\u00a0', 'encode', 'hex', 'hex'],
    ['<~!!', 'decode', 'hex', 'framing'], ['!!~>', 'decode', 'hex', 'framing'], ['<~~>~>', 'decode', 'hex', 'framing'],
    ['y', 'decode', 'hex', 'character'], ['v', 'decode', 'hex', 'character'], ['\u00a0', 'decode', 'hex', 'character'],
    ['!', 'decode', 'hex', 'group'], ['!z', 'decode', 'hex', 'group'], ['!!!!!z!', 'decode', 'hex', 'group'],
    ['uuuuu', 'decode', 'hex', 'overflow'], ['uu', 'decode', 'hex', 'overflow'], ['s8W-"', 'decode', 'hex', 'overflow'],
    ['s8W-!', 'decode', 'utf8', 'utf8'],
  ] as const
  it.each(invalid)('rejects %j (%s / %s): %s', (input, mode, format, code) => {
    try { convert(input, mode, format); expect.fail('Expected an error') }
    catch (error) { expect(error).toBeInstanceOf(Ascii85Error); expect((error as Ascii85Error).code).toBe(code) }
  })
  it('handles the maximum input and zero-run expansion', () => {
    const text = '🌍'.repeat(50000)
    expect(convert(convert(text, 'encode', 'utf8').slice(2, -2).slice(0, 100000), 'decode', 'hex').length).toBe(160000)
    expect(convert(text, 'encode', 'utf8').length).toBe(250004)
    expect(convert('00'.repeat(50000), 'encode', 'hex')).toBe(`<~${'z'.repeat(12500)}~>`)
    expect(convert('z'.repeat(100000), 'decode', 'hex')).toBe('00'.repeat(400000))
  })
})
