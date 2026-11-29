import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { ContentTypeError, parseContentType } from '../content-type'

function rejects(input: string, code: ContentTypeError['code']) {
  try { parseContentType(input); expect.fail('Expected rejection') }
  catch (error) { expect(error).toBeInstanceOf(ContentTypeError); expect((error as ContentTypeError).code).toBe(code) }
}
describe('HTTP Content-Type parsing', () => {
  it('parses RFC 9110 text/html examples equivalently while preserving value case', () => {
    for (const input of ['text/html;charset=utf-8', 'Text/HTML;Charset="utf-8"', 'text/html; charset="utf-8"']) {
      expect(parseContentType(input)).toEqual({ type: 'text', subtype: 'html', mediaType: 'text/html', suffix: null, parameters: [{ name: 'charset', value: 'utf-8' }], normalized: 'text/html; charset=utf-8' })
    }
    expect(parseContentType('TEXT/HTML; CHARSET=UTF-8').parameters[0].value).toBe('UTF-8')
  })
  it('accepts an optional case-insensitive exact header name and surrounding OWS', () => {
    expect(parseContentType('\tcoNTent-TyPe:\t Application/Problem+JSON \t').normalized).toBe('application/problem+json')
  })
  it('handles quoted semicolons, commas, equals, escapes, tabs and empty values', () => {
    const result = parseContentType('multipart/form-data; boundary="abc;=,def"; note="a\\\"b\\\\c\\ d\t"; empty=""')
    expect(result.parameters).toEqual([{ name: 'boundary', value: 'abc;=,def' }, { name: 'note', value: 'a"b\\c d\t' }, { name: 'empty', value: '' }])
    expect(result.normalized).toBe('multipart/form-data; boundary="abc;=,def"; note="a\\\"b\\\\c d\t"; empty=""')
    expect(parseContentType(result.normalized)).toEqual(result)
  })
  it('retains parameter order, percent escapes, extended values and special property names', () => {
    expect(parseContentType("application/x-test; z=%20; title*=UTF-8''a%20b; __proto__=x; constructor=y").parameters).toEqual([
      { name: 'z', value: '%20' }, { name: 'title*', value: "UTF-8''a%20b" }, { name: '__proto__', value: 'x' }, { name: 'constructor', value: 'y' },
    ])
  })
  it('accepts empty semicolon members from the HTTP parameters grammar', () => {
    expect(parseContentType('text/plain; ;\t; charset=utf-8;;; ').normalized).toBe('text/plain; charset=utf-8')
  })
  it.each([
    ['application/ld+json', 'json'], ['image/svg+xml', 'xml'], ['application/a+b+c', 'c'],
    ['application/json', null], ['application/+json', null], ['application/json+', null],
  ])('extracts a syntactic suffix from %s', (input, suffix) => expect(parseContentType(input).suffix).toBe(suffix))
  it('does not infer defaults, sniff content or enforce registrations and multipart semantics', () => {
    expect(parseContentType('text/plain').parameters).toEqual([])
    expect(parseContentType('unknown/unregistered; charset=unknown').normalized).toBe('unknown/unregistered; charset=unknown')
    expect(parseContentType('multipart/form-data').parameters).toEqual([])
  })
  it.each(['', ' ', '\t'])('rejects empty input %j', input => rejects(input, 'required'))
  it.each([
    'text', '/plain', 'text/', 'text /plain', 'text/ plain', 'text/plain/other', 'text/plain, application/json',
    'text/plain; a', 'text/plain; =x', 'text/plain; a=', 'text/plain; a =b', 'text/plain; a= b',
    'text/plain; a="x"tail', 'text/plain; a=x y', 'text/plain; a="unfinished', 'text/plain; a="x\\',
    'text/plain; a="x"; b', 'text/plain (comment)', 'Accept: text/plain', 'Content-Type : text/plain',
    'Content-Type:', 'text/plain\r\n', 'text/plain\n x=y', 'text/plain; a=中文', 'text/plain; a="é"',
    'text/plain; a="\0"', 'text/plain; a="\u007f"', 'text/plain; a="\u000b"', '\u00a0text/plain',
  ])('rejects malformed or out-of-profile input %j', input => rejects(input, 'syntax'))
  it.each(['*/*', 'text/*', '*/json'])('rejects wildcard media types %s', input => rejects(input, 'wildcard'))
  it.each(['text/plain; charset=x; CHARSET=y', 'text/plain; A=""; a=x', 'text/plain; __proto__=x; __PROTO__=y'])('rejects ambiguous duplicate names %s', input => rejects(input, 'duplicate'))
  it('enforces character limit at the exact boundary, including a header prefix', () => {
    const base = 'Content-Type: application/'
    const input = base + 'x'.repeat(8192 - base.length)
    expect(parseContentType(input).subtype).toHaveLength(8192 - base.length)
    rejects(input + 'x', 'limit')
  })
  it('accepts exactly 50 parameters, including empty values, and rejects 51', () => {
    const input = 'a/b' + Array.from({ length: 50 }, (_, i) => `;p${i}=""`).join('')
    expect(parseContentType(input).parameters).toHaveLength(50)
    rejects(input + ';last=v', 'limit')
  })
  it('round-trips arbitrary printable ASCII and tab parameter values without loss', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 32, max: 126 }), { maxLength: 100 }), chars => {
      const value = '\t' + String.fromCharCode(...chars)
      const input = 'application/example; name="' + value.replace(/["\\]/g, '\\$&') + '"'
      const parsed = parseContentType(input)
      expect(parsed.parameters).toEqual([{ name: 'name', value }])
      expect(parseContentType(parsed.normalized)).toEqual(parsed)
    }), { numRuns: 200 })
  })
})
