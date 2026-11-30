export type Ascii85Mode = 'encode' | 'decode'
export type Ascii85Format = 'utf8' | 'hex'
export type Ascii85ErrorCode = 'length' | 'unicode' | 'hex' | 'framing' | 'character' | 'group' | 'overflow' | 'utf8'
export class Ascii85Error extends Error {
  constructor(public code: Ascii85ErrorCode) { super(code) }
}
const whitespace = /[ \t\r\n\f\v]/g
const fail = (code: Ascii85ErrorCode): never => { throw new Ascii85Error(code) }

function encode(bytes: Uint8Array): string {
  const groups: string[] = []
  for (let i = 0; i < bytes.length; i += 4) {
    const count = Math.min(4, bytes.length - i)
    let value = 0
    for (let j = 0; j < 4; j++) value = value * 256 + (j < count ? bytes[i + j] : 0)
    if (count === 4 && value === 0) { groups.push('z'); continue }
    let group = ''
    for (let j = 0; j < 5; j++) { group = String.fromCharCode(value % 85 + 33) + group; value = Math.floor(value / 85) }
    groups.push(group.slice(0, count + 1))
  }
  return `<~${groups.join('')}~>`
}

function decode(input: string): Uint8Array {
  let text = input.replace(whitespace, '')
  if (text.startsWith('<~') || text.endsWith('~>')) {
    if (!text.startsWith('<~') || !text.endsWith('~>')) fail('framing')
    text = text.slice(2, -2)
  }
  if (text.includes('~')) fail('framing')
  const bytes: number[] = [], group: number[] = []
  const flush = (count: number) => {
    let value = 0
    for (let i = 0; i < 5; i++) value = value * 85 + (group[i] ?? 84)
    if (value > 0xffffffff) fail('overflow')
    const chunk = [Math.floor(value / 0x1000000), Math.floor(value / 0x10000) % 256, Math.floor(value / 256) % 256, value % 256]
    bytes.push(...chunk.slice(0, count))
    group.length = 0
  }
  for (const char of text) {
    if (char === 'z') {
      if (group.length) fail('group')
      bytes.push(0, 0, 0, 0)
    } else {
      const value = char.charCodeAt(0) - 33
      if (value < 0 || value > 84) fail('character')
      group.push(value)
      if (group.length === 5) flush(4)
    }
  }
  if (group.length === 1) fail('group')
  if (group.length) flush(group.length - 1)
  return Uint8Array.from(bytes)
}

/** Adobe ASCII85 (not RFC 1924 Base85 or Z85). All arithmetic stays below 2^53. */
export function convertAscii85(input: string, mode: Ascii85Mode, format: Ascii85Format): string {
  if (input.length > 100_000) fail('length')
  if (mode === 'encode') {
    let bytes: Uint8Array
    if (format === 'hex') {
      const hex = input.replace(whitespace, '')
      if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) fail('hex')
      bytes = Uint8Array.from(hex.match(/../g) ?? [], pair => parseInt(pair, 16))
    } else {
      if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(input)) fail('unicode')
      bytes = new TextEncoder().encode(input)
    }
    return encode(bytes)
  }
  const bytes = decode(input)
  if (format === 'hex') return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }
  catch { return fail('utf8') }
}
