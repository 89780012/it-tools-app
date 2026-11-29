/** A bounded, ASCII-only RFC 6797 STS field-value parser. No network access. */
export class HstsError extends Error {
  constructor(public code: 'required' | 'limit' | 'syntax' | 'duplicate' | 'maxAge' | 'subdomains') {
    super(code)
    this.name = 'HstsError'
  }
}
export const hstsLimits = { input: 8192, directives: 50, digits: 100 } as const
export type HstsDirective = { name: string; value: string | null }
const tokenCharacter = /[!#$%&'*+.^_`|~0-9A-Za-z-]/
const token = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
function fail(code: HstsError['code']): never { throw new HstsError(code) }

export function analyzeHsts(source: string) {
  if (source.length > hstsLimits.input) fail('limit')
  if (!source.trim()) fail('required')
  // Header lines, CR/LF, non-ASCII and control bytes are outside this tool's input profile.
  if (/[^\x20-\x7e\t]/.test(source)) fail('syntax')
  let position = 0
  const directives: HstsDirective[] = [], seen = new Set<string>()
  const skipSpace = () => { while (source[position] === ' ' || source[position] === '\t') position++ }
  const readToken = () => {
    const start = position
    while (position < source.length && tokenCharacter.test(source[position])) position++
    return source.slice(start, position)
  }
  while (position < source.length) {
    skipSpace()
    // RFC 6797 permits empty members between semicolons and at either end.
    if (source[position] === ';') { position++; continue }
    if (position === source.length) break
    const name = readToken().toLowerCase()
    if (!name) fail('syntax')
    if (seen.has(name)) fail('duplicate')
    seen.add(name)
    skipSpace()
    let value: string | null = null
    if (source[position] === '=') {
      position++; skipSpace()
      if (source[position] === '"') {
        position++
        value = ''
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
      skipSpace()
    }
    if (position < source.length && source[position] !== ';') fail('syntax')
    directives.push({ name, value })
    if (directives.length > hstsLimits.directives) fail('limit')
  }
  const age = directives.find(item => item.name === 'max-age')
  if (!age || age.value === null || !/^[0-9]+$/.test(age.value)) fail('maxAge')
  if (age.value.length > hstsLimits.digits) fail('limit')
  const seconds = BigInt(age.value), enabled = seconds > 0n
  const subdomains = directives.find(item => item.name === 'includesubdomains')
  if (subdomains && subdomains.value !== null) fail('subdomains')
  const includeSubDomains = !!subdomains
  const preload = directives.some(item => item.name === 'preload' && item.value === null)
  const extensions = directives.filter(item => !['max-age', 'includesubdomains'].includes(item.name))
  const normalized = directives.map(({ name, value }) => {
    if (name === 'max-age') return `max-age=${seconds}`
    if (name === 'includesubdomains') return 'includeSubDomains'
    return name + (value === null ? '' : `=${token.test(value) ? value : '"' + value.replace(/["\\]/g, '\\$&') + '"'}`)
  }).join('; ')
  return {
    normalized, seconds: String(seconds), enabled, includeSubDomains, preload,
    minimumAge: seconds >= 31536000n,
    preloadDirectives: seconds >= 31536000n && includeSubDomains && preload,
    duration: { days: String(seconds / 86400n), hours: String(seconds / 3600n % 24n), minutes: String(seconds / 60n % 60n), seconds: String(seconds % 60n) },
    extensions, directives,
  }
}
