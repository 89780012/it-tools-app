export type DataUrlErrorCode = 'required' | 'limit' | 'scheme' | 'comma' | 'characters' | 'escape' | 'metadata' | 'base64'
export class DataUrlError extends Error {
  constructor(public code: DataUrlErrorCode) { super(code); this.name = 'DataUrlError' }
}
const fail = (code: DataUrlErrorCode): never => { throw new DataUrlError(code) }
const token = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
const urlCharacters = /^[A-Za-z0-9\-_.!~*'();/?:@&=+$,%]*$/

/** Percent-decode to bytes, without UTF-8 interpretation or form '+' rules. */
function percentBytes(value: string): Uint8Array<ArrayBuffer> {
  const bytes: number[] = []
  for (let index = 0; index < value.length; index++) {
    if (value[index] !== '%') bytes.push(value.charCodeAt(index))
    else {
      const pair = value.slice(index + 1, index + 3)
      if (!/^[0-9a-fA-F]{2}$/.test(pair)) fail('escape')
      bytes.push(parseInt(pair, 16)); index += 2
    }
  }
  return new Uint8Array(bytes)
}

export function inspectDataUrl(input: string) {
  if (!input) fail('required')
  if (input.length > 200000) fail('limit')
  if (!/^data:/i.test(input)) fail('scheme')
  const comma = input.indexOf(',')
  if (comma < 0) fail('comma')
  if (comma - 5 > 2048) fail('limit')
  // A strict RFC 2397 URL profile: no silent trimming, fragment removal or repairs.
  if (!urlCharacters.test(input.slice(5))) fail('characters')
  const parts = input.slice(5, comma).split(';')
  const declaredType = Array.from(percentBytes(parts[0]), byte => String.fromCharCode(byte)).join('')
  const omittedType = declaredType === ''
  const mediaType = omittedType ? 'text/plain' : declaredType.toLowerCase()
  if (!omittedType && (declaredType.split('/').length !== 2 || !declaredType.split('/').every(part => token.test(part)))) fail('metadata')
  const encoded = parts.at(-1)?.toLowerCase() === 'base64'
  if (encoded) parts.pop()
  if (parts.length - 1 > 50) fail('limit')
  const parameters: { name: string; value: string }[] = []
  const names = new Set<string>()
  for (const part of parts.slice(1)) {
    const equal = part.indexOf('=')
    if (equal <= 0) fail('metadata')
    const name = Array.from(percentBytes(part.slice(0, equal)), byte => String.fromCharCode(byte)).join('').toLowerCase()
    const value = Array.from(percentBytes(part.slice(equal + 1)), byte => String.fromCharCode(byte)).join('')
    if (!token.test(name) || names.has(name) || !value || /[^\x20-\x7e]/.test(value)) fail('metadata')
    parameters.push({ name, value }); names.add(name)
  }
  let bytes = percentBytes(input.slice(comma + 1))
  if (encoded) {
    const source = Array.from(bytes, byte => String.fromCharCode(byte)).join('')
    if (source.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(source)) fail('base64')
    const binary = atob(source)
    if (btoa(binary) !== source) fail('base64')
    bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  }
  let utf8: string | null = null
  try { utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) } catch { /* Binary is valid input. */ }
  return {
    mediaType, omittedType, parameters,
    charset: parameters.find(parameter => parameter.name === 'charset')?.value ?? (omittedType ? 'US-ASCII' : null),
    encoding: encoded ? 'base64' as const : 'percent' as const,
    bytes, utf8,
    hex: Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(' '),
    base64: btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')),
  }
}
