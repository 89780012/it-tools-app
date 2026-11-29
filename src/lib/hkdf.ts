/** RFC 5869 extract-and-expand via Web Crypto. Inputs never leave the browser. */
export const HKDF_HASHES = ['SHA-256', 'SHA-384', 'SHA-512'] as const
export type HkdfInput = { ikm: string; salt: string; info: string; format: string; hash: string; length: string }
export class HkdfError extends Error {
  constructor(public code: 'limit' | 'infoLimit' | 'unicode' | 'hex' | 'format' | 'hash' | 'length' | 'unavailable' | 'failed', public field: keyof HkdfInput) { super(code) }
}
function bytes(value: string, format: string, field: 'ikm' | 'salt' | 'info') {
  if (value.length > 10000) throw new HkdfError('limit', field)
  if (format === 'hex') {
    const compact = value.replace(/[\t\n\r ]/g, '')
    if (!/^(?:[a-fA-F0-9]{2})*$/.test(compact)) throw new HkdfError('hex', field)
    return Uint8Array.from(compact.match(/../g) ?? [], part => parseInt(part, 16))
  }
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) throw new HkdfError('unicode', field)
  return new TextEncoder().encode(value)
}
export function validateHkdf(input: HkdfInput) {
  if (!['text', 'hex'].includes(input.format)) throw new HkdfError('format', 'format')
  if (!(HKDF_HASHES as readonly string[]).includes(input.hash)) throw new HkdfError('hash', 'hash')
  if (!/^[0-9]{1,4}$/.test(input.length) || Number(input.length) < 1 || Number(input.length) > 1024) throw new HkdfError('length', 'length')
  const info = bytes(input.info, input.format, 'info')
  if (info.length > 1024) throw new HkdfError('infoLimit', 'info')
  return { ikm: bytes(input.ikm, input.format, 'ikm'), salt: bytes(input.salt, input.format, 'salt'), info, hash: input.hash, length: Number(input.length) }
}
export async function deriveHkdf(input: HkdfInput) {
  const params = validateHkdf(input)
  if (!globalThis.crypto?.subtle) throw new HkdfError('unavailable', 'ikm')
  try {
    const key = await crypto.subtle.importKey('raw', params.ikm, 'HKDF', false, ['deriveBits'])
    const output = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: params.hash, salt: params.salt, info: params.info }, key, params.length * 8))
    return { hex: Array.from(output, byte => byte.toString(16).padStart(2, '0')).join(''), base64: btoa(String.fromCharCode(...output)), hash: params.hash, length: params.length, ikmBytes: params.ikm.length, saltBytes: params.salt.length, infoBytes: params.info.length }
  } catch { throw new HkdfError('failed', 'ikm') }
}
