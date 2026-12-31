import { parse } from 'lossless-json'

export class LosslessJsonDocumentError extends Error {
  constructor(public code: 'emptyJson' | 'invalidJson' | 'duplicateKey' | 'inputLimit' | 'depthLimit') {
    super(code)
    this.name = 'LosslessJsonDocumentError'
  }
}

// The parser only reports duplicate keys whose values differ. Check equal
// values too, after parsing has established that every token is valid JSON.
function assertUniqueKeys(source: string) {
  const objects: Set<string>[] = []
  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (character === '{') objects.push(new Set())
    else if (character === '}') objects.pop()
    else if (character === '"') {
      const start = index
      index++
      while (source[index] !== '"') index += source[index] === '\\' ? 2 : 1
      let next = index + 1
      while (next < source.length && /[\x20\t\r\n]/.test(source[next])) next++
      if (source[next] !== ':') continue
      const keys = objects.at(-1)!
      const key = JSON.parse(source.slice(start, index + 1)) as string
      if (keys.has(key)) throw new LosslessJsonDocumentError('duplicateKey')
      keys.add(key)
    }
  }
}

export function readLosslessJsonDocument(source: string, limits: { input: number; depth: number }): unknown {
  if (source.length > limits.input) throw new LosslessJsonDocumentError('inputLimit')
  if (/^[\x20\t\r\n]*$/.test(source)) throw new LosslessJsonDocumentError('emptyJson')

  let depth = 0
  let quoted = false
  let escaped = false
  // Bound the recursive parser before invoking it. Brackets in strings are data.
  for (const character of source) {
    if (quoted) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') quoted = false
    } else if (character === '"') quoted = true
    else if (character === '[' || character === '{') {
      if (++depth > limits.depth) throw new LosslessJsonDocumentError('depthLimit')
    } else if (character === ']' || character === '}') depth--
  }

  try {
    const value = parse(source, null, {
      onDuplicateKey: () => { throw new LosslessJsonDocumentError('duplicateKey') },
    })
    assertUniqueKeys(source)
    return value
  } catch (error) {
    if (error instanceof LosslessJsonDocumentError) throw error
    throw new LosslessJsonDocumentError('invalidJson')
  }
}
