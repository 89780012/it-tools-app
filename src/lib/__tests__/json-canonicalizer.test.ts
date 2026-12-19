import { describe, expect, it } from 'vitest'
import {
  canonicalizeJson,
  JsonCanonicalizerError,
  JSON_CANONICALIZER_MAX_DEPTH,
  JSON_CANONICALIZER_MAX_INPUT,
  JSON_CANONICALIZER_MAX_OUTPUT,
} from '../json-canonicalizer'

function expectCode(source: string, code: JsonCanonicalizerError['code']) {
  expect(() => canonicalizeJson(source)).toThrowError(
    expect.objectContaining({ code }),
  )
}

describe('RFC 8785 JSON canonicalization', () => {
  it('sorts keys recursively, keeps array order and uses ECMAScript number output', () => {
    expect(canonicalizeJson(
      '{"z":1E+30,"items":[{"b":2,"a":1},3],"10":"ten","2":"two","a":333333333.33333329}',
    )).toBe('{"10":"ten","2":"two","a":333333333.3333333,"items":[{"a":1,"b":2},3],"z":1e+30}')
  })

  it('sorts property names by UTF-16 code units and preserves ordinary Unicode', () => {
    expect(canonicalizeJson('{"€":1,"😀":2,"\\u0080":3,"1":4,"\\r":5,"\\u000f":6}'))
      .toBe('{"\\r":5,"\\u000f":6,"1":4,"\u0080":3,"€":1,"😀":2}')
  })

  it('normalizes escaped keys, negative zero, equivalent numbers and empty roots', () => {
    expect(canonicalizeJson('{"b":-0.0,"\\u0061":1.00e0}')).toBe('{"a":1,"b":0}')
    expect(canonicalizeJson('[]')).toBe('[]')
    expect(canonicalizeJson('null')).toBe('null')
    expect(canonicalizeJson('"hello"')).toBe('"hello"')
  })

  it('treats prototype-like property names as ordinary data', () => {
    expect(canonicalizeJson('{"__proto__":{"b":2,"a":1},"constructor":true}'))
      .toBe('{"__proto__":{"a":1,"b":2},"constructor":true}')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it.each(['', ' \n\t'])('rejects empty input %j', source => expectCode(source, 'empty'))

  it.each([
    '{',
    '{"x":1,}',
    '01',
    'NaN',
    '{"a":1,"a":1}',
    '{"a":1,"\\u0061":2}',
    '[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[0]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]',
  ])('rejects malformed or ambiguous JSON %j', source => {
    expect(() => canonicalizeJson(source)).toThrow(JsonCanonicalizerError)
  })

  it('rejects numbers outside the finite IEEE-754 range and unpaired surrogates', () => {
    expectCode('1e400', 'nonFiniteNumber')
    expectCode('"\\ud800"', 'invalidUnicode')
    expectCode('{"\\udfff":1}', 'invalidUnicode')
  })

  it('accepts the exact input and nesting limits and rejects the next unit or level', () => {
    const atLimit = `"${'a'.repeat(JSON_CANONICALIZER_MAX_INPUT - 2)}"`
    expect(canonicalizeJson(atLimit)).toBe(atLimit)
    expectCode(`${atLimit} `, 'inputLimit')

    const depth = `${'['.repeat(JSON_CANONICALIZER_MAX_DEPTH)}0${']'.repeat(JSON_CANONICALIZER_MAX_DEPTH)}`
    expect(canonicalizeJson(depth)).toBe(depth)
    expectCode(`[${depth}]`, 'depthLimit')
  })

  it('rejects canonical output above the published limit', () => {
    const source = `[${Array(60_000).fill('1e20').join(',')}]`
    expect(source.length).toBeLessThan(JSON_CANONICALIZER_MAX_INPUT)
    expectCode(source, 'outputLimit')
  })
})
