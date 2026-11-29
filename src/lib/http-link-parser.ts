export type HttpLinkErrorCode = 'required' | 'length' | 'ascii' | 'syntax' | 'target' | 'duplicate' | 'links' | 'parameters'
export class HttpLinkError extends Error {
  constructor(public code: HttpLinkErrorCode, public position = 0) {
    super(code)
    this.name = 'HttpLinkError'
  }
}
export interface LinkParameter { name: string; value: string | null }
export interface HeaderLink { target: string; parameters: LinkParameter[] }
export interface HttpLinkResult { links: HeaderLink[]; normalized: string }
const tokenChar = /[!#$%&'*+.^_`|~0-9A-Za-z-]/
const token = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
const quote = (value: string) => token.test(value) ? value : '"' + value.replace(/["\\]/g, '\\$&') + '"'

/** Strict bounded Link field structure. Targets receive URI character checks, not URI resolution. */
export function parseHttpLink(input: string): HttpLinkResult {
  if (input.length > 16384) throw new HttpLinkError('length')
  if (/[^\x20-\x7e\t]/.test(input)) throw new HttpLinkError('ascii')
  const prefix = input.match(/^[ \t]*Link:/i)?.[0].length ?? 0
  const source = input.slice(prefix)
  let i = 0
  const fail = (code: HttpLinkErrorCode): never => { throw new HttpLinkError(code, prefix + i + 1) }
  const space = () => { while (source[i] === ' ' || source[i] === '\t') i++ }
  const readToken = () => {
    const start = i
    while (i < source.length && tokenChar.test(source[i])) i++
    return source.slice(start, i)
  }
  const links: HeaderLink[] = []
  space()
  if (i === source.length) fail('required')
  while (i < source.length) {
    if (links.length === 100) fail('links')
    if (source[i] !== '<') fail('syntax')
    i++
    const start = i
    while (i < source.length && source[i] !== '>') {
      if (source[i] === '%') {
        if (!/^[0-9A-Fa-f]{2}$/.test(source.slice(i + 1, i + 3))) fail('target')
        i += 3
      } else {
        if (!/[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=]/.test(source[i])) fail('target')
        i++
      }
    }
    if (source[i] !== '>') fail('syntax')
    const target = source.slice(start, i++)
    const parameters: LinkParameter[] = [], seen = new Set<string>()
    space()
    while (source[i] === ';') {
      if (parameters.length === 50) fail('parameters')
      i++; space()
      const name = readToken().toLowerCase()
      if (!name) fail('syntax')
      if (seen.has(name)) fail('duplicate')
      seen.add(name); space()
      let value: string | null = null
      if (source[i] === '=') {
        i++; space()
        if (source[i] === '"') {
          i++; value = ''
          let closed = false
          while (i < source.length) {
            const char = source[i++]
            if (char === '"') { closed = true; break }
            if (char === '\\') {
              if (i === source.length) fail('syntax')
              value += source[i++]
            } else value += char
          }
          if (!closed) fail('syntax')
        } else {
          value = readToken()
          if (!value) fail('syntax')
        }
        space()
      }
      parameters.push({ name, value })
    }
    links.push({ target, parameters })
    if (i === source.length) break
    if (source[i] !== ',') fail('syntax')
    i++; space()
    if (i === source.length) fail('syntax')
  }
  const normalized = links.map(({ target, parameters }) => `<${target}>` + parameters.map(({ name, value }) =>
    `; ${name}${value === null ? '' : '=' + quote(value)}`,
  ).join('')).join(', ')
  return { links, normalized }
}
