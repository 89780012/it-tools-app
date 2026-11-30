export type BencodeMode = 'utf8' | 'hex'
export type BencodeErrorCode = 'inputLimit' | 'byteLimit' | 'empty' | 'hex' | 'unicode' | 'syntax' | 'integer' | 'bytes' | 'dictionary' | 'depth' | 'nodes' | 'trailing'
export class BencodeError extends Error {
  constructor(public code: BencodeErrorCode, public offset = 0) { super(code) }
}
export interface BencodeBytes { type: 'bytes'; hex: string; text: string | null }
export type BencodeValue = BencodeBytes | { type: 'integer'; value: string } |
  { type: 'list'; items: BencodeValue[] } |
  { type: 'dictionary'; entries: { key: BencodeBytes; value: BencodeValue }[] }
export interface BencodeResult { byteLength: number; valueCount: number; value: BencodeValue }

export const BENCODE_EXAMPLE = 'd4:infod6:lengthi12345e4:name9:hello.txtee'

/** Strict, bounded Bencode inspection. Offsets refer to decoded bytes, starting at zero. */
export function decodeBencode(input: string, mode: BencodeMode): BencodeResult {
  if (input.length > 120_000) throw new BencodeError('inputLimit')
  let data: Uint8Array
  if (mode === 'hex') {
    const compact = input.replace(/[ \t\r\n]/g, '')
    if (!/^(?:[0-9a-fA-F]{2})*$/.test(compact)) throw new BencodeError('hex')
    data = Uint8Array.from(compact.match(/../g) ?? [], pair => parseInt(pair, 16))
  } else {
    for (let i = 0; i < input.length; i++) {
      const unit = input.charCodeAt(i)
      if (unit >= 0xd800 && unit <= 0xdbff) {
        const next = input.charCodeAt(++i)
        if (!(next >= 0xdc00 && next <= 0xdfff)) throw new BencodeError('unicode')
      } else if (unit >= 0xdc00 && unit <= 0xdfff) throw new BencodeError('unicode')
    }
    data = new TextEncoder().encode(input)
  }
  if (data.length > 50_000) throw new BencodeError('byteLimit')
  if (!data.length) throw new BencodeError('empty')
  let offset = 0, valueCount = 0
  const fail = (code: BencodeErrorCode, at = offset): never => { throw new BencodeError(code, at) }
  const count = () => { if (++valueCount > 2000) fail('nodes') }
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const digit = (byte: number) => byte >= 48 && byte <= 57
  function bytes(): BencodeBytes {
    count()
    const start = offset
    while (digit(data[offset])) offset++
    const lengthText = new TextDecoder().decode(data.subarray(start, offset))
    if (!/^(0|[1-9][0-9]*)$/.test(lengthText) || data[offset] !== 58) fail('bytes', start)
    offset++
    const length = Number(lengthText)
    if (!Number.isSafeInteger(length) || length > data.length - offset) fail('bytes', start)
    const payload = data.subarray(offset, offset + length)
    offset += length
    let text: string | null = null
    try { text = decoder.decode(payload) } catch { /* Binary strings retain their exact hex bytes. */ }
    return { type: 'bytes', hex: Array.from(payload, byte => byte.toString(16).padStart(2, '0')).join(''), text }
  }
  function parse(depth: number): BencodeValue {
    const start = offset, token = data[offset]
    if (digit(token)) return bytes()
    count()
    if (token === 105) {
      offset++
      const first = offset
      while (offset < data.length && data[offset] !== 101) offset++
      const value = Array.from(data.subarray(first, offset), byte => String.fromCharCode(byte)).join('')
      if (offset === data.length || !/^(0|-?[1-9][0-9]*)$/.test(value) || value.replace('-', '').length > 1000) fail('integer', start)
      offset++
      return { type: 'integer', value }
    }
    if (token !== 108 && token !== 100) fail('syntax', start)
    if (depth >= 32) fail('depth', start)
    offset++
    if (token === 108) {
      const items: BencodeValue[] = []
      while (offset < data.length && data[offset] !== 101) items.push(parse(depth + 1))
      if (offset === data.length) fail('syntax')
      offset++
      return { type: 'list', items }
    }
    const entries: { key: BencodeBytes; value: BencodeValue }[] = []
    let previous: string | undefined
    while (offset < data.length && data[offset] !== 101) {
      const keyStart = offset
      if (!digit(data[offset])) fail('dictionary')
      const key = bytes()
      // Hex strings have the same lexicographic order as unsigned byte sequences.
      if (previous !== undefined && key.hex <= previous) fail('dictionary', keyStart)
      previous = key.hex
      entries.push({ key, value: parse(depth + 1) })
    }
    if (offset === data.length) fail('syntax')
    offset++
    return { type: 'dictionary', entries }
  }
  const value = parse(0)
  if (offset !== data.length) fail('trailing')
  return { byteLength: data.length, valueCount, value }
}
