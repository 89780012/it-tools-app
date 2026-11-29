import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { HttpLinkError, parseHttpLink } from '../http-link-parser'

describe('HTTP Link header parser', () => {
  it('parses pagination, preload and valueless extensions in order', () => {
    expect(parseHttpLink(' \tLiNk: </items?p=2>; REL="next"; title="Next, page", </app.css>; rel=preload; as=style; crossorigin ')).toEqual({
      links: [
        { target: '/items?p=2', parameters: [{ name: 'rel', value: 'next' }, { name: 'title', value: 'Next, page' }] },
        { target: '/app.css', parameters: [{ name: 'rel', value: 'preload' }, { name: 'as', value: 'style' }, { name: 'crossorigin', value: null }] },
      ],
      normalized: '</items?p=2>; rel=next; title="Next, page", </app.css>; rel=preload; as=style; crossorigin',
    })
  })
  it('keeps separators inside targets and quoted values, and decodes quoted pairs', () => {
    const input = '<https://example.com/a,b;c?q=%2F#part>; title="a,;\\\"b\\\\c"; rel="next prev"'
    const result = parseHttpLink(input)
    expect(result.links[0]).toEqual({ target: 'https://example.com/a,b;c?q=%2F#part', parameters: [
      { name: 'title', value: 'a,;"b\\c' }, { name: 'rel', value: 'next prev' },
    ] })
    expect(result.normalized).toBe(input)
  })
  it('distinguishes absent values, empty values and empty references without resolving targets', () => {
    expect(parseHttpLink('<>; flag; empty="", <../x>; rel=NEXT, <../x>; rel=prev').links).toEqual([
      { target: '', parameters: [{ name: 'flag', value: null }, { name: 'empty', value: '' }] },
      { target: '../x', parameters: [{ name: 'rel', value: 'NEXT' }] },
      { target: '../x', parameters: [{ name: 'rel', value: 'prev' }] },
    ])
    expect(parseHttpLink('<a>; x \t= \t"a\\b"; title*=UTF-8\'\'a%20b').links[0].parameters).toEqual([
      { name: 'x', value: 'ab' }, { name: 'title*', value: "UTF-8''a%20b" },
    ])
  })
  it.each([
    ['', 'required'], [' \tLink: ', 'required'], ['\n', 'ascii'], ['<é>', 'ascii'], ['\ufeff<a>', 'ascii'],
    ['<a>\r\nLink: <b>', 'ascii'], ['<a>;x="\u0000"', 'ascii'], ['<a>;x="\u007f"', 'ascii'],
    ['Link : <a>', 'syntax'], ['Other: <a>', 'syntax'], ['a', 'syntax'], ['<a', 'syntax'],
    ['<a>,', 'syntax'], [',<a>', 'syntax'], ['<a>,, <b>', 'syntax'], ['<a> <b>', 'syntax'],
    ['<a>;', 'syntax'], ['<a>;; x=y', 'syntax'], ['<a>;=x', 'syntax'], ['<a>;x=', 'syntax'],
    ['<a>;x="abc', 'syntax'], ['<a>;x="abc\\', 'syntax'], ['<a>;x="a"junk', 'syntax'],
    ['<a>;x=two words', 'syntax'], ['<a>;x=y=z', 'syntax'], ['<a>;REL=next;rel=prev', 'duplicate'],
    ['<a>;x;x=""', 'duplicate'], ['<a b>', 'target'], ['<a\\b>', 'target'], ['<a|b>', 'target'],
    ['<a{b}>', 'target'], ['<a"b>', 'target'], ['<a%>', 'target'], ['<a%2>', 'target'], ['<a%zz>', 'target'],
    ['<a\tb>', 'target'], ['<a<b>', 'target'], ['a'.repeat(16385), 'length'],
    [Array(101).fill('<a>').join(','), 'links'], ['<a>' + Array.from({ length: 51 }, (_, i) => `;p${i}`).join(''), 'parameters'],
  ])('rejects invalid or excessive input %#', (input, code) => {
    try { parseHttpLink(input); expect.fail('Expected rejection') }
    catch (error) { expect(error).toBeInstanceOf(HttpLinkError); expect(error).toMatchObject({ code }) }
  })
  it('reports original 1-based character positions, including the header prefix', () => {
    expect(() => parseHttpLink('Link: <a%zz>')).toThrow(expect.objectContaining({ code: 'target', position: 9 }))
    expect(() => parseHttpLink('<a>;x="')).toThrow(expect.objectContaining({ code: 'syntax', position: 8 }))
  })
  it('accepts exact limits, repeated targets, and all URI reference punctuation', () => {
    expect(parseHttpLink('<' + 'a'.repeat(16382) + '>').normalized).toHaveLength(16384)
    expect(parseHttpLink(Array(100).fill('<a>').join(',')).links).toHaveLength(100)
    expect(parseHttpLink('<a>' + Array.from({ length: 50 }, (_, i) => `;p${i}`).join('')).links[0].parameters).toHaveLength(50)
    const target = "//[2001:db8::1]:443/a-._~!$&'()*+,;=:@?q=%20#f"
    expect(parseHttpLink(`<${target}>`).links[0].target).toBe(target)
  })
  it('normalization preserves parsed information and is idempotent for generated quoted values', () => {
    const value = fc.array(fc.integer({ min: 9, max: 126 }).filter(n => n === 9 || n >= 32), { maxLength: 80 }).map(chars => String.fromCharCode(...chars))
    fc.assert(fc.property(fc.array(fc.record({ target: fc.constantFrom('', '../x', '/a,b;c', 'https://e.test/%2F?q=a+b'), value }), { minLength: 1, maxLength: 12 }), rows => {
      const input = rows.map(row => `<${row.target}>; TITLE="${row.value.replace(/["\\]/g, '\\$&')}"; flag`).join(', ')
      const result = parseHttpLink(input)
      expect(result.links).toEqual(rows.map(row => ({ target: row.target, parameters: [{ name: 'title', value: row.value }, { name: 'flag', value: null }] })))
      expect(parseHttpLink(result.normalized)).toEqual(result)
    }), { numRuns: 300, seed: 145 })
  })
})
