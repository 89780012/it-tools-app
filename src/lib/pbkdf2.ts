export const PBKDF2_HASHES = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as const
export type Pbkdf2Hash = typeof PBKDF2_HASHES[number]
export type Pbkdf2Input = { password: string; salt: string; saltFormat: string; hash: string; iterations: string; length: string }
export type Pbkdf2Field = keyof Pbkdf2Input
export class Pbkdf2Error extends Error {
  constructor(public code: string, public field: Pbkdf2Field) { super(code) }
}
const hexOf = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
function textBytes(value: string, field: 'password' | 'salt') {
  if (value.length > 10000) throw new Pbkdf2Error(field + 'Limit', field)
  // Reject lone surrogates rather than silently replacing password characters.
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) throw new Pbkdf2Error('unicode', field)
  return new TextEncoder().encode(value)
}
export function validatePbkdf2(input: Pbkdf2Input) {
  const password = textBytes(input.password, 'password')
  if (input.salt.length > 10000) throw new Pbkdf2Error('saltLimit', 'salt')
  let salt: Uint8Array<ArrayBuffer>
  if (input.saltFormat === 'text') salt = textBytes(input.salt, 'salt')
  else if (input.saltFormat === 'hex') {
    const compact = input.salt.replace(/[\t\n\r ]/g, '')
    if (!/^(?:[0-9a-fA-F]{2})*$/.test(compact)) throw new Pbkdf2Error('hex', 'salt')
    salt = Uint8Array.from(compact.match(/../g) ?? [], byte => parseInt(byte, 16))
  } else throw new Pbkdf2Error('format', 'saltFormat')
  if (!(PBKDF2_HASHES as readonly string[]).includes(input.hash)) throw new Pbkdf2Error('algorithm', 'hash')
  if (!/^[0-9]{1,7}$/.test(input.iterations) || Number(input.iterations) < 1 || Number(input.iterations) > 1000000) throw new Pbkdf2Error('iterations', 'iterations')
  if (!/^[0-9]{1,2}$/.test(input.length) || Number(input.length) < 1 || Number(input.length) > 64) throw new Pbkdf2Error('length', 'length')
  return { password, salt, hash: input.hash as Pbkdf2Hash, iterations: Number(input.iterations), length: Number(input.length) }
}
export async function derivePbkdf2(input: Pbkdf2Input) {
  const params = validatePbkdf2(input)
  if (!globalThis.crypto?.subtle) throw new Pbkdf2Error('unavailable', 'password')
  try {
    const key = await crypto.subtle.importKey('raw', params.password, 'PBKDF2', false, ['deriveBits'])
    const bytes = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: params.hash, salt: params.salt, iterations: params.iterations }, key, params.length * 8))
    return { hex: hexOf(bytes), base64: btoa(String.fromCharCode(...bytes)), saltHex: hexOf(params.salt), saltBytes: params.salt.length, hash: params.hash, iterations: params.iterations, length: params.length }
  } catch { throw new Pbkdf2Error('failed', 'password') }
}
export function randomPbkdf2Salt() {
  if (!globalThis.crypto?.getRandomValues) throw new Pbkdf2Error('unavailable', 'salt')
  return hexOf(crypto.getRandomValues(new Uint8Array(16)))
}
