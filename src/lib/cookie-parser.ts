export type CookieErrorCode = 'limit' | 'empty' | 'characters' | 'count' | 'pair' | 'name' | 'value'
export class CookieParseError extends Error {
  constructor(public code: CookieErrorCode, public index = 0) { super(code); this.name = 'CookieParseError' }
}
export interface CookiePair { name: string; value: string; quoted: boolean }
function ows(value: string) {
  let start = 0, end = value.length
  while (start < end && (value[start] === ' ' || value[start] === '\t')) start++
  while (end > start && (value[end - 1] === ' ' || value[end - 1] === '\t')) end--
  return value.slice(start, end)
}
const token = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
// RFC 6265 cookie-octet: excludes whitespace, DQUOTE, comma, semicolon and backslash.
const octets = /^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*$/

/** Strict request Cookie syntax with ASCII boundary OWS; never accesses browser cookies. */
export function parseCookieHeader(input: string) {
  if (input.length > 16384) throw new CookieParseError('limit')
  if (/[^\x20-\x7E\t]/.test(input)) throw new CookieParseError('characters')
  const value = ows(ows(input).replace(/^Cookie:/i, ''))
  if (!value) throw new CookieParseError('empty')
  const members = value.split(';')
  if (members.length > 100) throw new CookieParseError('count')
  const seen = new Map<string, number>()
  const pairs: CookiePair[] = members.map((member, offset) => {
    const index = offset + 1, text = ows(member), equal = text.indexOf('=')
    if (equal < 0) throw new CookieParseError('pair', index)
    const name = text.slice(0, equal), raw = text.slice(equal + 1)
    if (!token.test(name)) throw new CookieParseError('name', index)
    const quoted = raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2
    const value = quoted ? raw.slice(1, -1) : raw
    if (!octets.test(value)) throw new CookieParseError('value', index)
    seen.set(name, (seen.get(name) ?? 0) + 1)
    return { name, value, quoted }
  })
  return {
    pairs,
    duplicateNames: [...seen].filter(([, count]) => count > 1).map(([name]) => name),
    header: 'Cookie: ' + pairs.map(pair => `${pair.name}=${pair.quoted ? '"' + pair.value + '"' : pair.value}`).join('; '),
  }
}
