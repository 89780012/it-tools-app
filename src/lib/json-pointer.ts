import { isLosslessNumber, stringify } from 'lossless-json'
import { LosslessJsonDocumentError, readLosslessJsonDocument } from './lossless-json-document'

export const POINTER_MAX_INPUT = 500_000
export const POINTER_MAX_LENGTH = 4_096
export const POINTER_MAX_DEPTH = 64
export const POINTER_MAX_OUTPUT = 5_000_000

export class JsonPointerError extends Error {
  constructor(
    public code:
      | 'emptyJson'
      | 'invalidJson'
      | 'duplicateKey'
      | 'inputLimit'
      | 'depthLimit'
      | 'pointerLimit'
      | 'invalidFragment'
      | 'invalidPointer'
      | 'invalidEscape'
      | 'missingKey'
      | 'invalidIndex'
      | 'indexRange'
      | 'scalarTraversal'
      | 'outputLimit',
    public field: 'json' | 'pointer',
    public step = 0,
  ) {
    super(code)
    this.name = 'JsonPointerError'
  }
}

function readJson(source: string): unknown {
  try {
    return readLosslessJsonDocument(source, { input: POINTER_MAX_INPUT, depth: POINTER_MAX_DEPTH })
  } catch (error) {
    if (error instanceof LosslessJsonDocumentError) throw new JsonPointerError(error.code, 'json')
    throw error
  }
}

export interface JsonPointerResult {
  output: string
  pointer: string
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null'
}

/** RFC 6901: a pointer selects exactly one value, including scalar roots. */
export function resolveJsonPointer(
  source: string,
  input: string,
): JsonPointerResult {
  let value = readJson(source)
  if (input.length > POINTER_MAX_LENGTH)
    throw new JsonPointerError('pointerLimit', 'pointer')
  let pointer = input
  if (pointer.startsWith('#')) {
    try {
      pointer = decodeURIComponent(pointer.slice(1))
    } catch {
      throw new JsonPointerError('invalidFragment', 'pointer')
    }
  }
  if (pointer !== '' && !pointer.startsWith('/'))
    throw new JsonPointerError('invalidPointer', 'pointer')
  const tokens = pointer === '' ? [] : pointer.slice(1).split('/')
  // Validate all escapes before traversal. A single replacement avoids decoding
  // ~01 twice: it denotes the literal key ~1, not a slash.
  const decoded = tokens.map((token, index) => {
    if (/~(?:[^01]|$)/.test(token))
      throw new JsonPointerError('invalidEscape', 'pointer', index + 1)
    return token.replace(/~[01]/g, (escape) => (escape === '~1' ? '/' : '~'))
  })
  for (const [index, token] of decoded.entries()) {
    const step = index + 1
    if (Array.isArray(value)) {
      if (!/^(0|[1-9][0-9]*)$/.test(token))
        throw new JsonPointerError('invalidIndex', 'pointer', step)
      const position = Number(token)
      if (!Number.isSafeInteger(position) || position >= value.length)
        throw new JsonPointerError('indexRange', 'pointer', step)
      value = value[position]
    } else if (
      value !== null &&
      typeof value === 'object' &&
      !isLosslessNumber(value)
    ) {
      if (!Object.hasOwn(value, token))
        throw new JsonPointerError('missingKey', 'pointer', step)
      value = (value as Record<string, unknown>)[token]
    } else {
      throw new JsonPointerError('scalarTraversal', 'pointer', step)
    }
  }
  const type =
    value === null
      ? 'null'
      : isLosslessNumber(value)
        ? 'number'
        : Array.isArray(value)
          ? 'array'
          : (typeof value as 'object' | 'string' | 'boolean')
  const output = stringify(value, null, 2)!
  if (output.length > POINTER_MAX_OUTPUT)
    throw new JsonPointerError('outputLimit', 'json')
  return { output, pointer, type }
}
