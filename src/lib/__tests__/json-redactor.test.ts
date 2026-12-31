import { describe, expect, it } from 'vitest'
import { redactJson, redactionExample, redactionLimits, redactionMarker } from '../json-redactor'

describe('JSON field redaction', () => {
  it('masks nested object fields, leaving arrays and exact numeric tokens intact', () => {
    const result = redactJson(redactionExample.source, redactionExample.rules, 'mask')
    expect(result).toMatchObject({
      ok: true,
      total: 3,
      matches: [{ name: 'email', count: 2 }, { name: 'accessToken', count: 1 }],
    })
    if (!result.ok) throw new Error('Expected valid example')
    expect(result.output).toContain('"requestId": 9007199254740993')
    expect(result.output).not.toContain('example.com')
    expect(JSON.parse(result.output).contacts).toEqual([{ email: redactionMarker, role: 'support' }])
  })

  it('removes properties by exact name, including the empty key and names with escapes', () => {
    const source = '[{"Email":"keep","email":{"email":1},"a\\nb":2,"":3,"0":4},"email",{"email ":"keep"}]'
    const result = redactJson(source, '["email","a\\nb","","0","missing"]', 'remove')
    expect(result).toMatchObject({
      ok: true,
      total: 5,
      matches: [{ name: 'email', count: 2 }, { name: 'a\nb', count: 1 }, { name: '', count: 1 },
        { name: '0', count: 1 }, { name: 'missing', count: 0 }],
    })
    if (!result.ok) throw new Error('Expected valid names')
    expect(JSON.parse(result.output)).toEqual([{ Email: 'keep' }, 'email', { 'email ': 'keep' }])
  })

  it('treats special object keys as data and retains number notation exactly', () => {
    const source = '{"__proto__":{"email":"demo"},"constructor":-0,"isLosslessNumber":true,"value":2.00e+450}'
    const masked = redactJson(source, '["__proto__"]', 'mask')
    expect(masked).toMatchObject({ ok: true, total: 1 })
    if (!masked.ok) throw new Error('Expected valid special keys')
    expect(masked.output).toContain('"__proto__": "[REDACTED]"')
    expect(masked.output).toContain('"constructor": -0')
    expect(masked.output).toContain('"isLosslessNumber": true')
    expect(masked.output).toContain('"value": 2.00e+450')
    expect(({} as Record<string, unknown>).email).toBeUndefined()
  })

  it.each(['"email"', '["email",1,true,null]', '{"Email":42}'])('withholds untouched data from export for %s', source => {
    expect(redactJson(source, '["email"]', 'remove')).toEqual({
      ok: true, output: '', total: 0, matches: [{ name: 'email', count: 0 }],
    })
  })

  it.each([
    ['  ', '["a"]', 'source', 'emptyJson'],
    ['{"a":1,}', '["a"]', 'source', 'invalidJson'],
    ['[{"a":1,"\\u0061":1}]', '["a"]', 'source', 'duplicateKey'],
    ['{"a":1,"a":2}', '["a"]', 'source', 'duplicateKey'],
    ['{"a":1}', '["a"', 'rules', 'invalidRules'],
    ['{"a":1}', '[]', 'rules', 'invalidRules'],
    ['{"a":1}', '{"a":1}', 'rules', 'invalidRules'],
    ['{"a":1}', '["a",1]', 'rules', 'invalidRules'],
  ])('rejects malformed or ambiguous input', (source, rules, field, code) => {
    expect(redactJson(source, rules, 'mask')).toEqual({ ok: false, error: { field, code } })
  })

  it('reports the position of a repeated name after JSON escape decoding', () => {
    expect(redactJson('{}', '["email","\\u0065mail"]', 'mask')).toEqual({
      ok: false, error: { field: 'rules', code: 'duplicateName', item: 2 },
    })
  })

  it('accepts the source, rule length, depth and name-count limits exactly', () => {
    const wrap = (depth: number) => '['.repeat(depth - 1) + '{"a":1}' + ']'.repeat(depth - 1)
    const source = wrap(redactionLimits.depth).padEnd(redactionLimits.input, ' ')
    const list = JSON.stringify(['a', ...Array.from({ length: redactionLimits.names - 1 }, (_, i) => String(i))])
    const rules = list.padEnd(redactionLimits.rules, ' ')
    expect(redactJson(source, rules, 'remove')).toMatchObject({ ok: true, total: 1 })
    expect(redactJson(source + ' ', rules, 'remove')).toMatchObject({ error: { code: 'inputLimit' } })
    expect(redactJson(source, rules + ' ', 'remove')).toMatchObject({ error: { code: 'rulesLimit' } })
    expect(redactJson(wrap(redactionLimits.depth + 1), rules, 'remove')).toMatchObject({ error: { code: 'depthLimit' } })
    expect(redactJson(source, list.slice(0, -1) + ',"extra"]', 'remove')).toMatchObject({ error: { code: 'tooManyNames' } })
  })

  it('allows large strings containing escaped quotes and brackets', () => {
    const longValue = 'not a key: "{[]}" '.repeat(8_000)
    const source = JSON.stringify({ longValue, a: 42 })
    expect(redactJson(source, '["a"]', 'remove')).toMatchObject({
      ok: true, total: 1, output: JSON.stringify({ longValue }, null, 2),
    })
  })

  it('rejects oversized pretty output without exposing a partial result', () => {
    const depth = redactionLimits.depth - 2
    const source = '['.repeat(depth) + '[' + '{"a":0},'.repeat(8_000) + '{"a":0}' + ']' + ']'.repeat(depth)
    expect(redactJson(source, '["a"]', 'mask')).toEqual({
      ok: false, error: { field: 'source', code: 'outputLimit' },
    })
  })
})
