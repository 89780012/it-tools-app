/** Strict JSON token scanning: values are never materialized or numerically converted. */
export interface JsonPosition { offset: number; line: number; column: number }
export interface DuplicateKey {
  key: string
  pointer: string
  object: JsonPosition
  occurrences: JsonPosition[]
}
export interface DuplicateKeyResult {
  valueCount: number
  objectCount: number
  duplicateKeyCount: number
  extraOccurrences: number
  duplicates: DuplicateKey[]
}
export type DuplicateKeyErrorCode = 'empty' | 'length' | 'syntax' | 'depth' | 'values' | 'path'
export class DuplicateKeyError extends Error {
  constructor(public code: DuplicateKeyErrorCode, public position: JsonPosition) { super(code) }
}
export const DUPLICATE_KEYS_EXAMPLE = '{\n  "service": "api",\n  "port": 8080,\n  "port": 9090,\n  "database": { "host": "primary", "h\\u006fst": "replica" },\n  "nodes": [{ "id": 1 }, { "id": 2 }]\n}'
export const JSON_INSPECTION_LIMITS = { length: 50_000, values: 2_000, depth: 32, path: 1_024 } as const

export function inspectDuplicateKeys(source: string): DuplicateKeyResult {
  if (source.length > JSON_INSPECTION_LIMITS.length) throw new DuplicateKeyError('length', { offset: 0, line: 1, column: 1 })
  let i = 0, valueCount = 0, objectCount = 0
  const duplicates: DuplicateKey[] = [], starts = [0]
  for (let p = 0; p < source.length; p++) {
    if (source[p] === '\r') { if (source[p + 1] === '\n') p++; starts.push(p + 1) }
    else if (source[p] === '\n') starts.push(p + 1)
  }
  function position(offset: number): JsonPosition {
    let low = 0, high = starts.length
    while (low + 1 < high) { const middle = (low + high) >>> 1; if (starts[middle] <= offset) low = middle; else high = middle }
    return { offset, line: low + 1, column: offset - starts[low] + 1 }
  }
  function fail(code: DuplicateKeyErrorCode, offset = i): never { throw new DuplicateKeyError(code, position(offset)) }
  const whitespace = () => { while (i < source.length && /[ \t\r\n]/.test(source[i])) i++ }
  function string(decode: boolean): string {
    const start = i
    if (source[i++] !== '"') fail('syntax', start)
    while (i < source.length) {
      const c = source[i++]
      if (c === '"') return decode ? JSON.parse(source.slice(start, i)) as string : ''
      if (c.charCodeAt(0) < 32) fail('syntax', i - 1)
      if (c === '\\') {
        const escape = source[i++]
        if (escape === 'u') {
          for (let digit = 0; digit < 4; digit++, i++) if (i >= source.length || !/[0-9a-fA-F]/.test(source[i])) fail('syntax')
        } else if (!escape || !'"\\/bfnrt'.includes(escape)) fail('syntax', Math.min(i - 1, source.length))
      }
    }
    fail('syntax', source.length)
  }
  const number = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
  function value(pointer: string, depth: number) {
    whitespace()
    if (pointer.length > JSON_INSPECTION_LIMITS.path) fail('path')
    if (++valueCount > JSON_INSPECTION_LIMITS.values) fail('values')
    const c = source[i]
    if (c === '{' || c === '[') {
      if (depth >= JSON_INSPECTION_LIMITS.depth) fail('depth')
      const open = i++, object = c === '{', close = object ? '}' : ']'
      if (object) objectCount++
      const keys = new Map<string, { first: number; group?: DuplicateKey }>()
      let index = 0
      whitespace()
      if (source[i] === close) { i++; return }
      while (true) {
        if (object) {
          const start = i, key = string(true)
          const child = `${pointer}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`
          if (child.length > JSON_INSPECTION_LIMITS.path) fail('path', start)
          const previous = keys.get(key)
          if (previous) {
            if (!previous.group) {
              previous.group = { key, pointer: child, object: position(open), occurrences: [position(previous.first)] }
              duplicates.push(previous.group)
            }
            previous.group.occurrences.push(position(start))
          } else keys.set(key, { first: start })
          whitespace()
          if (source[i++] !== ':') fail('syntax', i - 1)
          value(child, depth + 1)
        } else value(`${pointer}/${index++}`, depth + 1)
        whitespace()
        if (source[i] === close) { i++; return }
        if (source[i++] !== ',') fail('syntax', i - 1)
        whitespace()
      }
    }
    if (c === '"') { string(false); return }
    for (const literal of ['true', 'false', 'null']) if (source.startsWith(literal, i)) { i += literal.length; return }
    number.lastIndex = i
    const matched = number.exec(source)
    if (!matched) fail('syntax')
    i = number.lastIndex
  }
  whitespace()
  if (i === source.length) fail('empty')
  value('', 0); whitespace()
  if (i !== source.length) fail('syntax')
  duplicates.sort((a, b) => a.occurrences[0].offset - b.occurrences[0].offset)
  return { valueCount, objectCount, duplicateKeyCount: duplicates.length,
    extraOccurrences: duplicates.reduce((sum, group) => sum + group.occurrences.length - 1, 0), duplicates }
}
