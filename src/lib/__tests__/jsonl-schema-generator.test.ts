import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'
import { JSON_INSPECTION_LIMITS } from '../json-duplicate-keys'
import { generateJsonlSchema, JSONL_SCHEMA_EXAMPLE } from '../jsonl-schema-generator'

const draft = 'http://json-schema.org/draft-07/schema#'

function schemaFor(input: string, requireCommon = true) {
  const result = generateJsonlSchema(input, requireCommon)
  if (!result.ok) throw new Error(JSON.stringify(result))
  return JSON.parse(result.output)
}

describe('generateJsonlSchema', () => {
  it('infers required keys across records and expands integer to number when needed', () => {
    const schema = schemaFor(JSONL_SCHEMA_EXAMPLE)
    expect(schema).toEqual({
      $schema: draft,
      type: 'object',
      properties: {
        id: { type: 'integer' },
        total: { type: 'number' },
        note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      },
      required: ['id', 'total'],
    })
    expect(generateJsonlSchema(JSONL_SCHEMA_EXAMPLE)).toMatchObject({ ok: true, sampleCount: 3 })
    const validate = new Ajv({ ownProperties: true }).compile(schema)
    expect(JSONL_SCHEMA_EXAMPLE.split('\n').every(line => validate(JSON.parse(line)))).toBe(true)
    expect(validate({ id: 1, total: 3, unseen: 0 })).toBe(true)
    expect(validate({ total: 3 })).toBe(false)
    expect(validate({ id: 1, total: '3' })).toBe(false)
  })

  it('skips blank lines, accepts a leading BOM, and supports CRLF, LF and CR', () => {
    const input = '\uFEFF{"id":1}\r\n \t\r{"id":2}\n{"extra":0}\n'
    expect(generateJsonlSchema(input)).toMatchObject({ ok: true, sampleCount: 3 })
    expect(schemaFor(input)).toEqual({
      $schema: draft,
      type: 'object',
      properties: { id: { type: 'integer' }, extra: { type: 'integer' } },
    })
  })

  it('combines different root types without wrapping individual records in an array', () => {
    expect(schemaFor('null\n22\n[true]')).toEqual({
      $schema: draft,
      anyOf: [
        { type: 'null' },
        { type: 'integer' },
        { type: 'array', items: { type: 'boolean' } },
      ],
    })
  })

  it('merges nested arrays and objects within their own type branches', () => {
    const input = '[[], [{"id":1,"details":{"a":null}}], [{"id":2,"details":{"b":true}}], null, 3, {}]'
    const schema = schemaFor(input)
    expect(schema.items.anyOf).toEqual([
      { type: 'null' },
      { type: 'integer' },
      {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            details: { type: 'object', properties: { a: { type: 'null' }, b: { type: 'boolean' } } },
          },
          required: ['id', 'details'],
        },
      },
      { type: 'object' },
    ])
    expect(new Ajv().compile(schema)(JSON.parse(input))).toBe(true)
    expect(JSON.stringify(schemaFor(input, false))).not.toContain('"required"')
  })

  it('counts explicit null as present and keeps special property names', () => {
    const items = schemaFor('[{"__proto__":null,"constructor":{}},{"__proto__":null}]').items
    expect(Object.keys(items.properties)).toEqual(['__proto__', 'constructor'])
    expect(items.properties['__proto__']).toEqual({ type: 'null' })
    expect(items.properties.constructor).toEqual({ type: 'object' })
    expect(items.required).toEqual(['__proto__'])
  })

  it.each([
    ['null', 'null'],
    ['"sample"', 'string'],
    ['true', 'boolean'],
    ['[]', 'array'],
    ['{}', 'object'],
    ['-0.0e-99999', 'integer'],
    ['9e99999', 'integer'],
    ['7.500e1', 'integer'],
    ['1000e-3', 'integer'],
    ['1.0000000000000000000000000001', 'number'],
    ['1e-99999', 'number'],
    ['1000e-4', 'number'],
  ])('classifies the root value %s as %s', (input, type) => {
    expect(schemaFor(input)).toEqual({ $schema: draft, type })
  })

  it('rejects blank, malformed, trailing and duplicate inputs with the offending location', () => {
    expect(generateJsonlSchema(' \r\n')).toMatchObject({ ok: false, error: 'empty' })
    expect(generateJsonlSchema('true\r\n\r\n{"a": ]}')).toMatchObject({
      ok: false, error: 'syntax', line: 3, column: 7,
    })
    expect(generateJsonlSchema('true false')).toMatchObject({
      ok: false, error: 'syntax', line: 1, column: 6,
    })
    expect(generateJsonlSchema('{"a":0,"nested":{"b":1,"b":1},"\u005cu0061":0}')).toMatchObject({
      ok: false, error: 'duplicate', line: 1, column: 24,
    })
    expect(generateJsonlSchema(String.raw`{"a":0,"\u0061":0}`)).toMatchObject({
      ok: false, error: 'duplicate', line: 1, column: 8,
    })
  })

  it('accepts exact limits and rejects inputs one unit beyond each', () => {
    const nested = (depth: number) => '['.repeat(depth) + '0' + ']'.repeat(depth)
    const batch = (length: number) => Array(length).fill('0').join('\n')
    const path = (length: number) => JSON.stringify({ ['a'.repeat(length - 1)]: null })
    for (const [error, exact, longer] of [
      ['length', '"' + 'x'.repeat(JSON_INSPECTION_LIMITS.length - 2) + '"', ' '],
      ['depth', nested(JSON_INSPECTION_LIMITS.depth), nested(JSON_INSPECTION_LIMITS.depth + 1)],
      ['values', batch(JSON_INSPECTION_LIMITS.values), batch(JSON_INSPECTION_LIMITS.values + 1)],
      ['path', path(JSON_INSPECTION_LIMITS.path), path(JSON_INSPECTION_LIMITS.path + 1)],
    ]) {
      expect(generateJsonlSchema(exact)).toMatchObject({ ok: true })
      expect(generateJsonlSchema(error === 'length' ? exact + longer : longer)).toMatchObject({ ok: false, error })
    }
  })
})
