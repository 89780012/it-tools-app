import { decodeHTMLStrict, escapeUTF8 } from 'entities'

export const HTML_ENTITY_MAX_INPUT = 100000
export type HtmlEntityMode = 'encode' | 'decode'
export class HtmlEntityError extends Error {
  constructor(public code: 'length' | 'unicode' | 'reference' | 'numeric', public position = 0) {
    super(code)
    this.name = 'HtmlEntityError'
  }
}

/** Strict semicolon-terminated HTML references, decoded exactly once. */
export function convertHtmlEntities(input: string, mode: HtmlEntityMode): string {
  if (input.length > HTML_ENTITY_MAX_INPUT) throw new HtmlEntityError('length')
  for (let index = 0; index < input.length; index++) {
    const code = input.codePointAt(index)!
    if (code === 0 || (code >= 0xd800 && code <= 0xdfff)) throw new HtmlEntityError('unicode', index + 1)
    if (code > 0xffff) index++
  }
  if (mode === 'encode') return escapeUTF8(input)
  const reference = /&(?:#[xX][0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/y
  const parts: string[] = []
  let cursor = 0
  for (let start = input.indexOf('&'); start !== -1; start = input.indexOf('&', cursor)) {
    parts.push(input.slice(cursor, start))
    reference.lastIndex = start
    const match = reference.exec(input)
    if (!match) throw new HtmlEntityError('reference', start + 1)
    const token = match[0]
    if (token[1] === '#') {
      const hex = token[2].toLowerCase() === 'x'
      const code = Number.parseInt(token.slice(hex ? 3 : 2, -1), hex ? 16 : 10)
      if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) throw new HtmlEntityError('numeric', start + 1)
    }
    const decoded = decodeHTMLStrict(token)
    if (decoded === token) throw new HtmlEntityError('reference', start + 1)
    parts.push(decoded)
    cursor = reference.lastIndex
  }
  parts.push(input.slice(cursor))
  return parts.join('')
}
