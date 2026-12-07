import { parse } from 'lossless-json'
import { DuplicateKeyError, inspectDuplicateKeys, JSON_INSPECTION_LIMITS } from './json-duplicate-keys'

const draft = 'http://json-schema.org/draft-07/schema#'
const integer = Symbol('integer')
const number = Symbol('number')
type SampleObject = { [key: string]: Sample }
type Sample = SampleObject | Sample[] | string | boolean | null | typeof integer | typeof number
type Scalar = 'null' | 'boolean' | 'string' | 'number' | 'integer'
type Schema = {
  type?: Scalar | 'array' | 'object'
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  anyOf?: Schema[]
}

export const JSONL_SCHEMA_EXAMPLE = `{"id":101,"total":24.50,"note":"Gift wrap"}
{"id":102,"total":12,"note":null}
{"id":103,"total":40}`

export type SchemaGenerationResult =
  | { ok: true; output: string; sampleCount: number }
  | { ok: false; error: DuplicateKeyError['code'] | 'duplicate'; line?: number; column?: number }

// The parser supplies a valid JSON number token. Classify its mathematical
// value without rounding fractional digits or overflowing a JS number.
function parseNumber(token: string) {
  const [, whole, fraction = '', exponent = '0'] = /^-?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(token)!
  const digits = whole + fraction
  let significantEnd = digits.length
  while (significantEnd > 0 && digits[significantEnd - 1] === '0') significantEnd--
  return significantEnd === 0 || significantEnd <= whole.length + Number(exponent) ? integer : number
}

function inferObjects(objects: SampleObject[], requireCommon: boolean): Schema {
  const fields = new Map<string, Sample[]>()
  for (const object of objects) {
    for (const [key, value] of Object.entries(object)) {
      const observed = fields.get(key)
      if (observed) observed.push(value)
      else fields.set(key, [value])
    }
  }
  const schema: Schema = { type: 'object' }
  if (fields.size) {
    schema.properties = Object.fromEntries(
      [...fields].map(([key, values]) => [key, infer(values, requireCommon)]),
    )
  }
  if (requireCommon) {
    const required = [...fields].filter(([, values]) => values.length === objects.length).map(([key]) => key)
    if (required.length) schema.required = required
  }
  return schema
}

function infer(samples: Sample[], requireCommon: boolean): Schema {
  const scalars = new Set<Scalar>()
  const objects: SampleObject[] = []
  const arrays: Sample[][] = []
  for (const sample of samples) {
    if (sample === null) scalars.add('null')
    else if (sample === number) scalars.add('number')
    else if (sample === integer) scalars.add('integer')
    else if (typeof sample === 'string' || typeof sample === 'boolean') scalars.add(typeof sample === 'string' ? 'string' : 'boolean')
    else if (Array.isArray(sample)) arrays.push(sample)
    else objects.push(sample)
  }

  if (scalars.has('number')) scalars.delete('integer')
  const branches: Schema[] = [...scalars].map(type => ({ type }))
  if (arrays.length) {
    const items = arrays.flat()
    branches.push(items.length ? { type: 'array', items: infer(items, requireCommon) } : { type: 'array' })
  }
  if (objects.length) branches.push(inferObjects(objects, requireCommon))
  return branches.length === 1 ? branches[0] : { anyOf: branches }
}

export function generateJsonlSchema(source: string, requireCommon = true): SchemaGenerationResult {
  if (source.length > JSON_INSPECTION_LIMITS.length) return { ok: false, error: 'length' }
  const samples: Sample[] = []
  let totalValues = 0
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)
  for (const [index, entry] of lines.entries()) {
    if (/^[ \t]*$/.test(entry)) continue
    const line = index + 1
    try {
      const { duplicates, valueCount } = inspectDuplicateKeys(entry)
      if (duplicates.length) {
        const column = Math.min(...duplicates.map(group => group.occurrences[1].column))
        return { ok: false, error: 'duplicate', line, column }
      }
      totalValues += valueCount
      if (totalValues > JSON_INSPECTION_LIMITS.values) return { ok: false, error: 'values' }
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) throw error
      return { ok: false, error: error.code, line, column: error.position.column }
    }

    samples.push(parse(entry, null, { parseNumber }) as Sample)
  }
  if (!samples.length) return { ok: false, error: 'empty' }
  const schema = { $schema: draft, ...infer(samples, requireCommon) }
  return { ok: true, output: JSON.stringify(schema, null, 2) + '\n', sampleCount: samples.length }
}
