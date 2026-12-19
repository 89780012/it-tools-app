import { isLosslessNumber, parse } from 'lossless-json'

export const JSON_CANONICALIZER_MAX_INPUT = 500_000
export const JSON_CANONICALIZER_MAX_DEPTH = 64
export const JSON_CANONICALIZER_MAX_OUTPUT = 1_000_000

export class JsonCanonicalizerError extends Error {
  constructor(
    public code:
      | 'empty'
      | 'invalidJson'
      | 'duplicateKey'
      | 'depthLimit'
      | 'inputLimit'
      | 'outputLimit'
      | 'nonFiniteNumber'
      | 'invalidUnicode',
  ) {
    super(code)
    this.name = 'JsonCanonicalizerError'
  }
}

function checkDepth(source: string) {
  let depth = 0
  let quoted = false
  let escaped = false

  for (const character of source) {
    if (quoted) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') quoted = false
      continue
    }

    if (character === '"') quoted = true
    else if (character === '{' || character === '[') {
      depth++
      if (depth > JSON_CANONICALIZER_MAX_DEPTH)
        throw new JsonCanonicalizerError('depthLimit')
    } else if (character === '}' || character === ']') depth--
  }
}

function rejectDuplicateKeys(source: string) {
  const scopes: (Set<string> | null)[] = []
  const tokens = /"(?:[^"\\]|\\.)*"|[{}\[\]]/g

  for (const match of source.matchAll(tokens)) {
    const token = match[0]
    if (token === '{') scopes.push(new Set())
    else if (token === '[') scopes.push(null)
    else if (token === '}' || token === ']') scopes.pop()
    else {
      let next = match.index! + token.length
      while (next < source.length && /[\x20\t\r\n]/.test(source[next])) next++
      if (source[next] !== ':') continue

      const keys = scopes.at(-1)
      if (!keys) continue
      const key = JSON.parse(token) as string
      if (keys.has(key)) throw new JsonCanonicalizerError('duplicateKey')
      keys.add(key)
    }
  }
}

function assertUnicodeScalarString(value: string) {
  for (let index = 0; index < value.length; index++) {
    const unit = value.charCodeAt(index)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!Number.isFinite(next) || next < 0xdc00 || next > 0xdfff)
        throw new JsonCanonicalizerError('invalidUnicode')
      index++
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      throw new JsonCanonicalizerError('invalidUnicode')
    }
  }
}

function read(source: string): unknown {
  if (source.length > JSON_CANONICALIZER_MAX_INPUT)
    throw new JsonCanonicalizerError('inputLimit')
  if (/^[\x20\t\r\n]*$/.test(source))
    throw new JsonCanonicalizerError('empty')

  checkDepth(source)
  try {
    const value = parse(source, null, {
      onDuplicateKey: () => {
        throw new JsonCanonicalizerError('duplicateKey')
      },
    })
    // The parser callback ignores duplicates with identical values. JCS requires
    // unique property names regardless of their associated values.
    rejectDuplicateKeys(source)
    return value
  } catch (caught) {
    if (caught instanceof JsonCanonicalizerError) throw caught
    throw new JsonCanonicalizerError('invalidJson')
  }
}

export function canonicalizeJson(source: string): string {
  const value = read(source)
  const parts: string[] = []
  let length = 0

  function write(part: string) {
    length += part.length
    if (length > JSON_CANONICALIZER_MAX_OUTPUT)
      throw new JsonCanonicalizerError('outputLimit')
    parts.push(part)
  }

  function emit(current: unknown) {
    if (isLosslessNumber(current)) {
      const number = Number(current.value)
      if (!Number.isFinite(number))
        throw new JsonCanonicalizerError('nonFiniteNumber')
      write(JSON.stringify(number))
      return
    }

    if (typeof current === 'number') {
      if (!Number.isFinite(current))
        throw new JsonCanonicalizerError('nonFiniteNumber')
      write(JSON.stringify(current))
      return
    }

    if (typeof current === 'string') {
      assertUnicodeScalarString(current)
      write(JSON.stringify(current))
      return
    }

    if (current === null || typeof current === 'boolean') {
      write(JSON.stringify(current))
      return
    }

    if (Array.isArray(current)) {
      write('[')
      current.forEach((item, index) => {
        if (index) write(',')
        emit(item)
      })
      write(']')
      return
    }

    if (typeof current === 'object') {
      const object = current as Record<string, unknown>
      const keys = Object.keys(object).sort()
      write('{')
      keys.forEach((key, index) => {
        if (index) write(',')
        assertUnicodeScalarString(key)
        write(`${JSON.stringify(key)}:`)
        emit(object[key])
      })
      write('}')
      return
    }

    throw new JsonCanonicalizerError('invalidJson')
  }

  emit(value)
  return parts.join('')
}
