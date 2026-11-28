import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  convertQuotedPrintable as convert,
  MAX_QP_INPUT,
  QpError,
  type QpOptions,
} from '../quoted-printable'
const textEncode: QpOptions = { operation: 'encode', representation: 'text' }
const textDecode: QpOptions = { operation: 'decode', representation: 'text' }
const hexEncode: QpOptions = { operation: 'encode', representation: 'hex' }
const hexDecode: QpOptions = { operation: 'decode', representation: 'hex' }

describe('MIME Quoted-Printable', () => {
  it('encodes UTF-8, equals, whitespace and emoji using uppercase byte escapes', () => {
    expect(convert('Hello 世界!\t= €😀 ', textEncode)).toEqual({
      output: 'Hello=20=E4=B8=96=E7=95=8C!=09=3D=20=E2=82=AC=F0=9F=98=80=20',
      bytes: 24,
    })
  })
  it('normalizes text newlines to CRLF but preserves exact newline bytes in hex mode', () => {
    expect(convert('a\nb\rc\r\nd\n', textEncode)).toEqual({
      output: 'a\r\nb\r\nc\r\nd\r\n',
      bytes: 12,
    })
    expect(convert('61 0a 62 0d 63 0d 0a', hexEncode)).toEqual({
      output: 'a=0Ab=0Dc=0D=0A',
      bytes: 7,
    })
    expect(convert('a=0Ab=0Dc=0D=0A', hexDecode).output).toBe('610a620d630d0a')
  })
  it.each([1, 74, 75, 76, 77, 150, 151, 152])(
    'wraps %i ASCII bytes into legal physical lines',
    (count) => {
      const encoded = convert('x'.repeat(count), textEncode).output
      for (const line of encoded.split('\r\n'))
        expect(line.length).toBeLessThanOrEqual(76)
      expect(convert(encoded, textDecode).output).toBe('x'.repeat(count))
      if (count === 76) expect(encoded).toBe(`${'x'.repeat(75)}=\r\nx`)
    },
  )
  it('never splits =XX byte escapes, including multibyte characters across soft breaks', () => {
    const source = `${'x'.repeat(74)}€${'😀'.repeat(15)}`
    const encoded = convert(source, textEncode).output
    expect(encoded).toContain(`${'x'.repeat(74)}=\r\n=E2=82=AC`)
    expect(convert(encoded, textDecode).output).toBe(source)
  })
  it('decodes lowercase escapes and LF/CRLF soft breaks; underscores stay literal', () => {
    expect(convert('caf=c3=a9_au=\n_lait=\r\n!', textDecode)).toEqual({
      output: 'café_au_lait!',
      bytes: 14,
    })
  })
  it('removes unencoded trailing transport whitespace and canonicalizes hard line endings', () => {
    expect(convert('a \t\nb=20\r\n \t', textDecode)).toEqual({
      output: 'a\r\nb \r\n',
      bytes: 7,
    })
    expect(convert('a= \t\nb', textDecode).output).toBe('ab')
    expect(convert('a b\tc', textDecode).output).toBe('a b\tc')
    expect(convert('a\nb', hexDecode).output).toBe('610d0a62')
  })
  it('preserves BOM and allows a valid empty decoded body', () => {
    expect(convert('=EF=BB=BFhi', textDecode)).toEqual({
      output: '\uFEFFhi',
      bytes: 5,
    })
    expect(convert('=\n', textDecode)).toEqual({ output: '', bytes: 0 })
    expect(convert(' \t', textDecode)).toEqual({ output: '', bytes: 0 })
  })
  it('round-trips every possible byte in hex mode', () => {
    const hex = Array.from({ length: 256 }, (_, byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const encoded = convert(hex, hexEncode)
    expect(encoded.bytes).toBe(256)
    expect(encoded.output).toContain('=00')
    expect(encoded.output).toContain('=FF')
    expect(convert(encoded.output, hexDecode)).toEqual({
      output: hex,
      bytes: 256,
    })
  })
  it('round-trips generated binary bodies without exceeding the MIME line limit', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 1500 }), (bytes) => {
        const hex = Array.from(bytes, (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('')
        const encoded = convert(hex, hexEncode).output
        expect(encoded.split('\r\n').every((line) => line.length <= 76)).toBe(
          true,
        )
        expect(convert(encoded, hexDecode)).toEqual({
          output: hex,
          bytes: bytes.length,
        })
      }),
      { numRuns: 100 },
    )
  })
  it.each([
    ['', textEncode, 'empty'],
    ['', textDecode, 'empty'],
    [' \t\n', hexEncode, 'empty'],
    ['a', hexEncode, 'invalidHex'],
    ['0x41', hexEncode, 'invalidHex'],
    ['GG', hexEncode, 'invalidHex'],
    ['\uD800', textEncode, 'invalidUnicode'],
    ['\uDC00', textEncode, 'invalidUnicode'],
    ['=', textDecode, 'invalidEscape'],
    ['=A', textDecode, 'invalidEscape'],
    ['=GG', textDecode, 'invalidEscape'],
    ['=A\n', textDecode, 'invalidEscape'],
    ['世界', textDecode, 'invalidCharacter'],
    ['a\0b', textDecode, 'invalidCharacter'],
    ['a\u007fb', textDecode, 'invalidCharacter'],
    ['a\rb', textDecode, 'invalidNewline'],
    ['a'.repeat(77), textDecode, 'lineTooLong'],
    ['=FF', textDecode, 'invalidUtf8'],
    ['=C0=AF', textDecode, 'invalidUtf8'],
    ['=E4=B8', textDecode, 'invalidUtf8'],
  ] as const)(
    'rejects malformed input %j with %s / %s',
    (input, options, code) => {
      expect(() => convert(input, options)).toThrow(QpError)
      expect(() => convert(input, options)).toThrow(code)
    },
  )
  it('reports the physical line containing an error, even after a soft break', () => {
    try {
      convert('hello=\nworld\n=Q0', textDecode)
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(QpError)
      expect(error).toMatchObject({ code: 'invalidEscape', line: 3 })
    }
  })
  it('accepts the input limit and rejects excess data in both directions', () => {
    expect(convert('a'.repeat(MAX_QP_INPUT), textEncode).bytes).toBe(
      MAX_QP_INPUT,
    )
    expect(() => convert('a'.repeat(MAX_QP_INPUT + 1), textEncode)).toThrow(
      'inputLimit',
    )
    expect(() => convert('a'.repeat(MAX_QP_INPUT + 1), textDecode)).toThrow(
      'inputLimit',
    )
    const physical = `${'a'.repeat(74)}=\n`.repeat(1315) + 'a'.repeat(60)
    expect(physical.length).toBe(MAX_QP_INPUT)
    expect(convert(physical, textDecode).bytes).toBe(1315 * 74 + 60)
  })
})
