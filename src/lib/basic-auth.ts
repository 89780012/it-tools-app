/** Local UTF-8 Basic authentication conversion; no requests or credential verification. */
export type BasicAuthField = 'username' | 'password' | 'header'
export class BasicAuthError extends Error {
  constructor(public code: 'limit' | 'colon' | 'control' | 'unicode' | 'syntax' | 'base64' | 'utf8' | 'separator', public field: BasicAuthField) {
    super(code)
    this.name = 'BasicAuthError'
  }
}
const fail = (code: BasicAuthError['code'], field: BasicAuthField): never => { throw new BasicAuthError(code, field) }
function validate(value: string, field: 'username' | 'password') {
  if (value.length > 4096) fail('limit', field)
  if (/[\x00-\x1f\x7f]/.test(value)) fail('control', field)
  for (const character of value) {
    const unit = character.charCodeAt(0)
    if (character.length === 1 && unit >= 0xd800 && unit <= 0xdfff) fail('unicode', field)
  }
  if (field === 'username' && value.includes(':')) fail('colon', field)
}
function toBase64(bytes: Uint8Array) {
  // Bounded inputs; avoid spreading an unbounded array onto the JS stack.
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
export function encodeBasicAuth(username: string, password: string) {
  validate(username, 'username'); validate(password, 'password')
  const token = toBase64(new TextEncoder().encode(`${username}:${password}`))
  return { username, password, value: `Basic ${token}`, header: `Authorization: Basic ${token}` }
}
export function decodeBasicAuth(input: string): ReturnType<typeof encodeBasicAuth> {
  if (input.length > 40000) fail('limit', 'header')
  if (/[^\x20-\x7e\t]/.test(input)) fail('syntax', 'header')
  // No line folding, multiple headers, URL-safe alphabet or whitespace inside a token.
  const match = /^[ \t]*(?:Authorization:[ \t]*)?Basic[ \t]+([A-Za-z0-9+/]+={0,2})[ \t]*$/i.exec(input)
  if (!match) return fail('syntax', 'header')
  const token = match[1]
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(token)) fail('base64', 'header')
  const binary = atob(token)
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
  if (toBase64(bytes) !== token) fail('base64', 'header')
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }
  catch { return fail('utf8', 'header') }
  const colon = text.indexOf(':')
  if (colon < 0) fail('separator', 'header')
  try { return encodeBasicAuth(text.slice(0, colon), text.slice(colon + 1)) }
  catch (error) {
    if (error instanceof BasicAuthError) return fail(error.code, 'header')
    throw error
  }
}
