import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { decodeEmailHeader, EmailHeaderError, type EmailHeaderErrorCode } from '../email-header'

const decode = (text: string) => decodeEmailHeader(text).text
function rejects(input: string, code: EmailHeaderErrorCode, word = 1) {
  expect(() => decode(input)).toThrow(EmailHeaderError)
  try { decode(input) } catch (error) { expect(error).toMatchObject({ code, word }) }
}

describe('RFC 2047 encoded-word decoder', () => {
  it('decodes mixed B/Q, folds, charsets and ordinary Unicode', () => {
    const result = decodeEmailHeader('=?UTF-8?B?5L2g5aW9?=\r\n =?UTF-8?Q?_=F0=9F=8C=8D?= — =?ISO-8859-1?Q?caf=E9?=')
    expect(result.text).toBe('你好 🌍 — café')
    expect(result.words).toEqual([
      { source: '=?UTF-8?B?5L2g5aW9?=', charset: 'UTF-8', resolvedCharset: 'utf-8', encoding: 'B', bytes: 6, text: '你好' },
      { source: '=?UTF-8?Q?_=F0=9F=8C=8D?=', charset: 'UTF-8', resolvedCharset: 'utf-8', encoding: 'Q', bytes: 5, text: ' 🌍' },
      { source: '=?ISO-8859-1?Q?caf=E9?=', charset: 'ISO-8859-1', resolvedCharset: 'windows-1252', encoding: 'Q', bytes: 4, text: 'café' },
    ])
  })
  it.each([
    ['=?utf-8?q?Hello_world=21?=', 'Hello world!'],
    ['=?UTF-8?Q?=3D=3F=5F?=', '=?_'],
    ['=?UTF-8?B?SGVsbG8=?=', 'Hello'],
    ['=?Shift_JIS?Q?=93=FA=96=7B?=', '日本'],
    ['=?GB18030?B?xOO6ww==?=', '你好'],
    ['=?ISO-8859-1?Q?=80?=', '€'],
    ['=?US-ASCII?Q?Hello?=', 'Hello'],
    ['=?utf-8?B?77u/QQ==?=', '\ufeffA'],
    ['=?UTF-8?Q?=00=0D=0A?=', '\0\r\n'],
  ])('decodes %s', (input, expected) => expect(decode(input)).toBe(expected))
  it('removes only whitespace between encoded words', () => {
    const a = '=?utf-8?Q?A?=', b = '=?utf-8?Q?_B?='
    expect(decode(` \t${a}\t \r\n \t${b}  `)).toBe(' \tA B  ')
    expect(decode(`${a}\n \tplain\n ${b}`)).toBe('A \tplain  B')
    expect(decode(`${a} - ${b}`)).toBe('A -  B')
  })
  it('preserves plain text and unfolds its continuations without decoding HTML', () => {
    expect(decodeEmailHeader('  café 😀\n \t<script>x</script>  ')).toEqual({ text: '  café 😀 \t<script>x</script>  ', words: [] })
    expect(decode('=?utf-8?Q?=3Cb=3EHi=3C/b=3E?=')).toBe('<b>Hi</b>')
  })
  it.each(['', ' \t '])('rejects empty %j', input => rejects(input, 'required'))
  it.each(['a\nb', 'a\r\nb', 'a\rb', 'a\0b', 'a\x7fb', 'a\vb', 'a\r \nb'])('rejects raw breaks/controls %j', input => rejects(input, 'newline'))
  it.each(['=?utf-8?Q??=', '=?utf-8?X?a?=', '=?utf-8?Q?hello world?=', '=?utf-8?Q?é?=', '=?utf-8?Q?a?b?=', '=?utf-8?Q?x', 'text =?', '=?utf-8*en?Q?a?=', '=?bad charset?Q?a?=', '\ud800'])('rejects malformed candidate %j', input => rejects(input, 'syntax'))
  it.each(['A', 'AA=', 'A===', 'AB==', 'AAB=', 'SGVsbG8', '____', 'YWJj-==='])('rejects invalid/noncanonical Base64 %s', input => rejects(`=?utf-8?B?${input}?=`, 'base64'))
  it.each(['=', '=0', '=gg', 'abc=4Z'])('rejects invalid Q %s', input => rejects(`=?utf-8?Q?${input}?=`, 'q'))
  it.each(['utf-7', 'utf-32', 'x-unknown'])('rejects unsupported charset %s', charset => rejects(`=?${charset}?Q?a?=`, 'charset'))
  it.each(['=?utf-8?Q?=FF?=', '=?UTF-8?B?ww==?=', '=?utf-8?Q?=ED=A0=80?=', '=?US-ASCII?Q?=80?=', '=?ascii?B?/w==?='])('rejects invalid charset bytes %s', input => rejects(input, 'decode'))
  it('reports the failing word instead of exporting a partially decoded value', () => {
    rejects('=?utf-8?Q?ok?= plain =?utf-8?Q?=FF?=', 'decode', 2)
    rejects('=?utf-8?Q?ok?= =?utf-8?X?no?=', 'syntax', 2)
  })
  it('accepts 75 ASCII characters per word, rejects 76', () => {
    const input = '=?utf-8?Q?' + 'x'.repeat(75 - '=?utf-8?Q??='.length) + '?='
    expect(input).toHaveLength(75)
    expect(decode(input)).toBe('x'.repeat(63))
    rejects(input.replace('?=', 'x?='), 'wordLength')
  })
  it('limits words to 100, counting before decoding', () => {
    const word = '=?utf-8?Q?A?='
    expect(decodeEmailHeader(Array(100).fill(word).join(' ')).words).toHaveLength(100)
    rejects(Array(101).fill(word).join(' '), 'limit', 101)
  })
  it('bounds total input before unfolding or scanning', () => {
    expect(decode('a'.repeat(20000))).toHaveLength(20000)
    rejects('a'.repeat(20001), 'limit')
    rejects('a'.repeat(19999) + '\n ', 'limit')
  })
  it('round-trips independent UTF-8 B and Q encoders for Unicode scalars', () => {
    const scalar = fc.integer({ min: 0, max: 0x10ffff }).filter(n => n < 0xd800 || n > 0xdfff)
    fc.assert(fc.property(fc.array(scalar, { minLength: 1, maxLength: 4 }), points => {
      const text = String.fromCodePoint(...points), bytes = new TextEncoder().encode(text)
      const b = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
      const q = Array.from(bytes, byte => '=' + byte.toString(16).padStart(2, '0')).join('')
      expect(decode(`=?UTF-8?B?${b}?=`)).toBe(text)
      expect(decode(`=?UTF-8?Q?${q}?=`)).toBe(text)
    }), { numRuns: 200 })
  })
})
