import { parse } from 'lossless-json'
import { DuplicateKeyError, inspectDuplicateKeys, JSON_INSPECTION_LIMITS } from './json-duplicate-keys'

export const URI_TEMPLATE_LIMITS = {
  template: 12_000,
  variables: JSON_INSPECTION_LIMITS.length,
  output: 200_000,
} as const

export const uriTemplateExample = {
  template: '/repos{/owner,repo}/issues{?state,labels*,page}{#section}',
  variables: `{
  "owner": "demo",
  "repo": "web tools",
  "state": "open",
  "labels": ["bug", "needs review"],
  "page": 2,
  "section": "new"
}`,
}

type TemplateError = 'templateRequired' | 'templateLimit' | 'literal' | 'expression' | 'prefix' | 'outputLimit'
type VariableError = 'variablesLimit' | 'variablesComplexity' | 'json' | 'duplicate' | 'object' | 'value'
type ExpansionIssue =
  | { field: 'template'; code: TemplateError; position?: number }
  | { field: 'variables'; code: VariableError; line?: number; column?: number }

export class UriTemplateError extends Error {
  constructor(public issue: ExpansionIssue) { super(issue.code) }
}

type Value = string | string[] | Map<string, string>
const unpairedSurrogate = /[\uD800-\uDFFF]/u

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function scalar(value: unknown): string | undefined {
  if (value === null) return undefined
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'string' && !unpairedSurrogate.test(value)) return value
  throw new UriTemplateError({ field: 'variables', code: 'value' })
}

function readVariables(source: string) {
  if (source.length > URI_TEMPLATE_LIMITS.variables)
    throw new UriTemplateError({ field: 'variables', code: 'variablesLimit' })
  const variables = new Map<string, Value>()
  if (!source.trim()) return variables

  try {
    const inspection = inspectDuplicateKeys(source)
    if (inspection.duplicates.length)
      throw new UriTemplateError({ field: 'variables', code: 'duplicate' })
  } catch (error) {
    if (!(error instanceof DuplicateKeyError)) throw error
    const { line, column } = error.position
    throw new UriTemplateError({
      field: 'variables',
      code: error.code === 'syntax' || error.code === 'empty' ? 'json' : 'variablesComplexity',
      line, column,
    })
  }

  // URI Templates expand strings. Retain the source spelling of JSON numbers.
  const object: unknown = parse(source, null, { parseNumber: token => token })
  if (!isObject(object)) throw new UriTemplateError({ field: 'variables', code: 'object' })
  for (const [name, value] of Object.entries(object)) {
    if (Array.isArray(value)) {
      const members = value.map(scalar).filter(member => member !== undefined)
      if (members.length) variables.set(name, members)
    } else if (isObject(value)) {
      const members = new Map<string, string>()
      for (const [key, member] of Object.entries(value)) {
        const text = scalar(member)
        if (unpairedSurrogate.test(key)) throw new UriTemplateError({ field: 'variables', code: 'value' })
        if (text !== undefined) members.set(key, text)
      }
      if (members.size) variables.set(name, members)
    } else {
      const text = scalar(value)
      if (text !== undefined) variables.set(name, text)
    }
  }
  return variables
}

type Operator = { first: string; separator: string; named?: boolean; empty?: string; reserved?: boolean }
const simple: Operator = { first: '', separator: ',' }
const operators = new Map<string, Operator>([
  ['+', { first: '', separator: ',', reserved: true }],
  ['#', { first: '#', separator: ',', reserved: true }],
  ['.', { first: '.', separator: '.' }],
  ['/', { first: '/', separator: '/' }],
  [';', { first: ';', separator: ';', named: true }],
  ['?', { first: '?', separator: '&', named: true, empty: '=' }],
  ['&', { first: '&', separator: '&', named: true, empty: '=' }],
])
const varSpec = /^((?:[\da-z_]|%[\da-f]{2})(?:\.?(?:[\da-z_]|%[\da-f]{2}))*)(?:\*|:([1-9]\d{0,3}))?$/i
const uriCharacter = /^[a-z\d._~:/?#\[\]@!$&'()*+,;=-]$/i
const hexTriplet = /^%[\da-f]{2}$/i
const continuationByte = '%[89AB][0-9A-F]'
// Match a complete UTF-8 percent sequence before trying a single byte or raw code point.
const prefixCharacters = new RegExp([
  `%(?:C[2-F]|D[0-F])${continuationByte}`,
  `(?:%E0%[AB][0-9A-F]|%E[1-9A-CEF]${continuationByte}|%ED%[89][0-9A-F])${continuationByte}`,
  `(?:%F0%[9AB][0-9A-F]|%F[1-3]${continuationByte}|%F4%8[0-9A-F])(?:${continuationByte}){2}`,
  '%[0-9A-F]{2}',
  '.',
].join('|'), 'gisu')

function encodeValue(value: string, reserved: boolean | undefined) {
  if (reserved) {
    return value.replace(/%[\dA-Fa-f]{2}|[^A-Za-z\d._~:/?#\[\]@!$&'()*+,;=-]/gu,
      part => hexTriplet.test(part) ? part : encodeURIComponent(part))
  }
  return encodeURIComponent(value).replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
}

function takePrefix(value: string, length: number) {
  let end = 0
  for (const match of value.matchAll(prefixCharacters)) {
    end = match.index + match[0].length
    if (--length === 0) break
  }
  return value.slice(0, end)
}

function formatValue(value: Value, name: string, operator: Operator, modifier: { explode: boolean; prefix?: number }): string {
  const encode = (text: string) => encodeValue(text, operator.reserved)
  const pair = (key: string, encoded: string) => key + (encoded ? `=${encoded}` : operator.empty ?? '')
  function named(encoded: string) {
    return operator.named ? pair(name, encoded) : encoded
  }

  if (typeof value === 'string') return named(encode(modifier.prefix ? takePrefix(value, modifier.prefix) : value))
  if (Array.isArray(value)) {
    return modifier.explode
      ? value.map(member => named(encode(member))).join(operator.separator)
      : named(value.map(encode).join(','))
  }
  const entries = Array.from(value, ([key, member]) => modifier.explode
    ? pair(encode(key), encode(member))
    : `${encode(key)},${encode(member)}`)
  return modifier.explode ? entries.join(operator.separator) : named(entries.join(','))
}

function isUnicodeLiteral(codePoint: number) {
  return (codePoint >= 0xA0 && codePoint <= 0xD7FF) ||
    (codePoint >= 0xE000 && codePoint <= 0xFDCF) ||
    (codePoint >= 0xFDF0 && codePoint <= 0xFFEF) ||
    (codePoint >= 0x10000 && (codePoint & 0xFFFF) <= 0xFFFD && (codePoint < 0xE0000 || codePoint >= 0xE1000))
}

export function expandUriTemplate(template: string, source: string) {
  if (!template.length) throw new UriTemplateError({ field: 'template', code: 'templateRequired' })
  if (template.length > URI_TEMPLATE_LIMITS.template)
    throw new UriTemplateError({ field: 'template', code: 'templateLimit' })

  const variables = readVariables(source)
  const omitted = new Set<string>()
  let uri = ''
  function append(text: string) {
    if (uri.length + text.length > URI_TEMPLATE_LIMITS.output)
      throw new UriTemplateError({ field: 'template', code: 'outputLimit' })
    uri += text
  }
  function expandExpression(expression: string, start: number) {
    const operator = operators.get(expression[0])
    const specs = operator ? expression.slice(1) : expression
    const mode = operator ?? simple
    let position = start + (operator ? 1 : 0)
    let separator = mode.first
    for (const spec of specs.split(',')) {
      const match = varSpec.exec(spec)
      if (!match) throw new UriTemplateError({ field: 'template', code: 'expression', position })
      const [, name, prefix] = match
      const value = variables.get(name)
      if (value === undefined) omitted.add(name)
      else {
        if (prefix && typeof value !== 'string')
          throw new UriTemplateError({ field: 'template', code: 'prefix', position })
        append(separator)
        append(formatValue(value, name, mode, { explode: spec.endsWith('*'), prefix: prefix ? Number(prefix) : undefined }))
        separator = mode.separator
      }
      position += spec.length + 1
    }
  }

  for (let offset = 0; offset < template.length;) {
    const character = template[offset]
    if (character === '{') {
      const end = template.indexOf('}', offset + 1)
      if (end === -1) throw new UriTemplateError({ field: 'template', code: 'expression', position: offset + 1 })
      expandExpression(template.slice(offset + 1, end), offset + 2)
      offset = end + 1
    } else if (character === '%' && hexTriplet.test(template.slice(offset, offset + 3))) {
      append(template.slice(offset, offset + 3))
      offset += 3
    } else if (uriCharacter.test(character)) {
      append(character)
      offset++
    } else {
      const codePoint = template.codePointAt(offset)!
      if (!isUnicodeLiteral(codePoint))
        throw new UriTemplateError({ field: 'template', code: 'literal', position: offset + 1 })
      const literal = String.fromCodePoint(codePoint)
      append(encodeURIComponent(literal))
      offset += literal.length
    }
  }
  return { uri, omitted: [...omitted] }
}
