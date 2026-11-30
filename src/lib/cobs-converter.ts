/** Standard COBS (not COBS/R), one packet, without a 00 frame delimiter. */
export type CobsMode = 'encode' | 'decode'
export type CobsErrorCode = 'length' | 'hex' | 'bytes' | 'empty' | 'zero' | 'truncated' | 'decodedSize'
export class CobsError extends Error {
  constructor(public code: CobsErrorCode, public limit = 0) { super(code); this.name = 'CobsError' }
}
export const COBS_MAX_CHARS = 65_000
export const COBS_MAX_PAYLOAD = 20_000
export const COBS_MAX_PACKET = COBS_MAX_PAYLOAD + Math.floor(COBS_MAX_PAYLOAD / 254) + 1

function parseHex(input: string, limit: number): Uint8Array {
  if (input.length > COBS_MAX_CHARS) throw new CobsError('length')
  // Only ASCII spacing is ignored; prefixes, punctuation and half bytes fail.
  const compact = input.replace(/[ \t\r\n]/g, '')
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(compact)) throw new CobsError('hex')
  if (compact.length / 2 > limit) throw new CobsError('bytes', limit)
  return Uint8Array.from(compact.match(/../g) ?? [], pair => parseInt(pair, 16))
}
function encode(bytes: Uint8Array): number[] {
  const output = [0]
  let index = 0, code = 1
  for (const byte of bytes) {
    if (byte === 0) {
      output[index] = code
      index = output.length; output.push(0); code = 1
    } else {
      output.push(byte); code++
      if (code === 255) {
        output[index] = code
        index = output.length; output.push(0); code = 1
      }
    }
  }
  // A final full 254-byte block needs no extra empty block.
  if (code === 1 && bytes.length > 0 && bytes[bytes.length - 1] !== 0) output.pop()
  else output[index] = code
  return output
}
function decode(bytes: Uint8Array): number[] {
  if (!bytes.length) throw new CobsError('empty')
  if (bytes.includes(0)) throw new CobsError('zero')
  const output: number[] = []
  let index = 0
  while (index < bytes.length) {
    const code = bytes[index++]
    if (index + code - 1 > bytes.length) throw new CobsError('truncated')
    for (let count = 1; count < code; count++) output.push(bytes[index++])
    if (code < 255 && index < bytes.length) output.push(0)
  }
  if (output.length > COBS_MAX_PAYLOAD) throw new CobsError('decodedSize')
  return output
}
export function convertCobs(input: string, mode: CobsMode) {
  const bytes = parseHex(input, mode === 'encode' ? COBS_MAX_PAYLOAD : COBS_MAX_PACKET)
  const output = mode === 'encode' ? encode(bytes) : decode(bytes)
  return {
    hex: output.map(byte => byte.toString(16).padStart(2, '0').toUpperCase()).join(' '),
    inputBytes: bytes.length,
    outputBytes: output.length,
  }
}
