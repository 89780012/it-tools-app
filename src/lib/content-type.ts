/** Bounded ASCII HTTP media-type parser (RFC 9110). No content sniffing or registry lookup. */
export class ContentTypeError extends Error {
  constructor(public code: 'required' | 'limit' | 'syntax' | 'duplicate' | 'wildcard' | 'weight') {
    super(code)
    this.name = 'ContentTypeError'
  }
}
const tokenChar = /[!#$%&'*+.^_`|~0-9A-Za-z-]/
const token = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
const fail = (code: ContentTypeError['code']): never => { throw new ContentTypeError(code) }
export function parseContentType(input: string) {
  if (input.length > 8192) fail('limit')
  if (!input.trim()) fail('required')
  if (/[^\x20-\x7e\t]/.test(input)) fail('syntax')
  // Only an exact header name is accepted, with no whitespace before the colon.
  const { type, subtype, mediaType, parameters, normalized } = parseMediaType(input.replace(/^[ \t]*Content-Type:/i, ''), false)
  const plus = subtype.lastIndexOf('+')
  return { type, subtype, mediaType, suffix: plus > 0 && plus < subtype.length - 1 ? subtype.slice(plus + 1) : null, parameters, normalized }
}

export function parseMediaRange(input: string) {
  if (input.length > 8192) fail('limit')
  if (/[^\x20-\x7e\t]/.test(input)) fail('syntax')
  return parseMediaType(input, true)
}

function parseMediaType(source: string, range: boolean) {
  let position = 0
  const space = () => { while (source[position] === ' ' || source[position] === '\t') position++ }
  const readToken = () => {
    const start = position
    while (position < source.length && tokenChar.test(source[position])) position++
    return source.slice(start, position)
  }
  space()
  const type = readToken().toLowerCase()
  if (!type || source[position++] !== '/') fail('syntax')
  const subtype = readToken().toLowerCase()
  if (!subtype) fail('syntax')
  if ((!range && (type === '*' || subtype === '*')) || (type === '*' && subtype !== '*')) fail('wildcard')
  const parameters: { name: string; value: string }[] = [], seen = new Set<string>()
  let quality = 1
  space()
  while (position < source.length) {
    if (source[position++] !== ';') fail('syntax')
    space()
    // HTTP parameters permit empty semicolon members.
    if (position === source.length || source[position] === ';') continue
    const name = readToken().toLowerCase()
    if (!name || source[position++] !== '=') fail('syntax')
    if (range && name === 'q') {
      const weight = readToken()
      space()
      if (!/^(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)$/.test(weight) || position !== source.length) fail('weight')
      quality = Number(weight)
      break
    }
    let value: string
    if (source[position] === '"') {
      position++; value = ''
      let closed = false
      while (position < source.length) {
        const char = source[position++]
        if (char === '"') { closed = true; break }
        if (char === '\\') {
          if (position === source.length) fail('syntax')
          value += source[position++]
        } else value += char
      }
      if (!closed) fail('syntax')
    } else {
      value = readToken()
      if (!value) fail('syntax')
    }
    if (seen.has(name)) fail('duplicate')
    seen.add(name)
    parameters.push({ name, value })
    if (parameters.length > 50) fail('limit')
    space()
    if (position < source.length && source[position] !== ';') fail('syntax')
  }
  const mediaType = `${type}/${subtype}`
  const normalized = mediaType + parameters.map(({ name, value }) =>
    `; ${name}=${token.test(value) ? value : '"' + value.replace(/["\\]/g, '\\$&') + '"'}`,
  ).join('')
  return { type, subtype, mediaType, parameters, normalized, quality }
}
