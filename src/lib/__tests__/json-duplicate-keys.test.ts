import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { inspectDuplicateKeys as scan, DuplicateKeyError, DUPLICATE_KEYS_EXAMPLE } from '../json-duplicate-keys'

function reject(input: string, code: DuplicateKeyError['code']) {
  expect(() => scan(input)).toThrow(DuplicateKeyError)
  try { scan(input) } catch (error) { expect(error).toMatchObject({ code }) }
}

describe('strict JSON duplicate key detection without value materialization', () => {
  it('detects both literal and escape-equivalent names in the example', () => {
    const r = scan(DUPLICATE_KEYS_EXAMPLE)
    expect(r).toMatchObject({ valueCount: 12, objectCount: 4, duplicateKeyCount: 2, extraOccurrences: 2 })
    expect(r.duplicates.map(d => [d.key, d.pointer, d.occurrences.length])).toEqual([['port', '/port', 2], ['host', '/database/host', 2]])
    expect(r.duplicates[0].object).toEqual({ offset: 0, line: 1, column: 1 })
    expect(r.duplicates[0].occurrences).toEqual([{ offset: 24, line: 3, column: 3 }, { offset: 40, line: 4, column: 3 }])
  })
  it('counts a repeated key once as a group, preserving every location', () => {
    expect(scan('{"a":1,"a":2,"a":3}')).toMatchObject({ duplicateKeyCount: 1, extraOccurrences: 2, valueCount: 4 })
    expect(scan('{"a":1,"a":2,"a":3}').duplicates[0].occurrences.map(p => p.offset)).toEqual([1, 7, 13])
  })
  it('keeps different object scopes separate, even beneath duplicate parent paths', () => {
    const r = scan('{"a":{"x":1,"x":2},"a":{"x":3,"x":4}}')
    expect(r.duplicates.map(g => g.pointer)).toEqual(['/a', '/a/x', '/a/x'])
    expect(r.duplicates[1].object.offset).not.toBe(r.duplicates[2].object.offset)
    expect(scan('[{"id":1},{"id":2}]').duplicates).toEqual([])
    expect(scan('[{"id":1,"id":2}]').duplicates[0].pointer).toBe('/0/id')
  })
  it('escapes empty, slash and tilde names as JSON Pointer tokens', () => {
    expect(scan('{"":1,"":2,"~/":3,"~/":4}').duplicates.map(d => d.pointer)).toEqual(['/', '/~0~1'])
  })
  it('handles prototype-like property names safely', () => {
    const r = scan('{"__proto__":0,"__proto__":1,"constructor":0,"constructor":1,"toString":1,"toString":2}')
    expect(r.duplicateKeyCount).toBe(3)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('compares decoded UTF-16 keys, preserving case and normalization', () => {
    expect(scan(String.raw`{"a":0,"\u0061":1,"😀":0,"\ud83d\ude00":1,"\ud800":0,"\ud800":1}`).duplicateKeyCount).toBe(3)
    expect(scan('{"a":1,"A":2,"é":3,"é":4}').duplicateKeyCount).toBe(0)
    expect(scan(String.raw`{"a\"\\\/\b\f\n\r\t":1,"a\u0022\u005c/\u0008\u000c\u000a\u000d\u0009":2}`).duplicateKeyCount).toBe(1)
  })
  it.each(['null','true','false','0','-0','1.2e-30','1e999','90071992547409931234567890','"a\\n😀"','[]','{}',' \t\r\n[true,false,null,{},[]]\r\n'])('accepts strict JSON %j', input => {
    const result = scan(input)
    expect(result.duplicates).toEqual([])
  })
  it('counts UTF-16 columns and CR/LF/CRLF lines correctly', () => {
    const input = '{\r\n"😀":0,\r"a":1,\n"a":2}'
    expect(scan(input).duplicates[0].occurrences).toEqual([
      { offset: input.indexOf('"a"'), line: 3, column: 1 },
      { offset: input.lastIndexOf('"a"'), line: 4, column: 1 },
    ])
    expect(scan('{"😀":0,"a":1,"a":2}').duplicates[0].occurrences.map(p => p.column)).toEqual([9,15])
  })
  it.each(['',' \t\r\n'])('rejects empty input %j', input => reject(input, 'empty'))
  it.each(['\ufeff{}','// comment\n{}','{"a":1,}','[1,]','[01]','+1','NaN','Infinity','undefined','1.','1e','-','[.1]','{a:1}',"{'a':1}",'{"a" 1}','{"a":}','{}{}','true false','[truefalse]','{"a":1 "a":2}','"unterminated','"\\x41"','"\\u0z00"','"\\u123"','"raw\nline"','"\0"','[','{','"\\','[1','{"a":1','[1,,2]','\u00a0null'])('rejects invalid syntax %j without partial results', input => reject(input, 'syntax'))
  it('reports a useful syntax location after a duplicate', () => {
    try { scan('{\n"a":1,\n"a":2,\n}') } catch (error) {
      expect(error).toMatchObject({ code: 'syntax', position: { line: 4, column: 1 } })
    }
  })
  it('enforces inclusive input, nesting, value and pointer limits', () => {
    expect(scan(' '.repeat(49_998) + '{}').valueCount).toBe(1)
    reject(' '.repeat(49_999) + '{}', 'length')
    expect(scan('['.repeat(32) + '0' + ']'.repeat(32)).valueCount).toBe(33)
    reject('['.repeat(33) + '0' + ']'.repeat(33), 'depth')
    expect(scan('[' + Array(1999).fill('0').join(',') + ']').valueCount).toBe(2000)
    reject('[' + Array(2000).fill('0').join(',') + ']', 'values')
    expect(scan(`{"${'a'.repeat(1023)}":0}`).valueCount).toBe(2)
    reject(`{"${'a'.repeat(1024)}":0}`, 'path')
    reject(`{"${'/'.repeat(512)}":0}`, 'path')
  })
  it('matches reference counts for 200 generated JSON documents', () => {
    function count(value: unknown): { values: number; objects: number } {
      if (!value || typeof value !== 'object') return { values: 1, objects: 0 }
      const children = Object.values(value).map(count)
      return { values: 1 + children.reduce((n, c) => n + c.values, 0), objects: (Array.isArray(value) ? 0 : 1) + children.reduce((n, c) => n + c.objects, 0) }
    }
    fc.assert(fc.property(fc.jsonValue({ maxDepth: 5 }), value => {
      const result = scan(JSON.stringify(value)), expected = count(value)
      expect(result).toMatchObject({ valueCount: expected.values, objectCount: expected.objects, duplicateKeyCount: 0, extraOccurrences: 0 })
    }), { numRuns: 200 })
  })
  it('finds all groups for 200 generated ordered member lists', () => {
    fc.assert(fc.property(fc.array(fc.string({ maxLength: 12 }), { minLength: 1, maxLength: 40 }), keys => {
      const source = '{' + [...keys, ...keys].map((key, index) => `${JSON.stringify(key)}:${index}`).join(',') + '}'
      const r = scan(source), unique = [...new Set(keys)]
      expect(r.duplicates.map(g => g.key)).toEqual(unique)
      expect(r.extraOccurrences).toBe(keys.length * 2 - unique.length)
      for (const g of r.duplicates) {
        expect(g.occurrences).toHaveLength(keys.filter(k => k === g.key).length * 2)
        for (const p of g.occurrences) expect(JSON.parse(source.slice(p.offset).match(/^"(?:[^"\\]|\\.)*"/)![0])).toBe(g.key)
      }
    }), { numRuns: 200 })
  })
})
