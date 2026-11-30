import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { BENCODE_EXAMPLE, BencodeError, decodeBencode, type BencodeErrorCode, type BencodeMode } from '../bencode-decoder'

const integer = (value: string) => ({ type: 'integer', value })
const bytes = (text: string) => ({ type: 'bytes', hex: Buffer.from(text).toString('hex'), text })
function error(input: string, code: BencodeErrorCode, offset = 0, mode: BencodeMode = 'utf8') {
  expect(() => decodeBencode(input, mode)).toThrow(BencodeError)
  try { decodeBencode(input, mode) } catch (caught) { expect(caught).toMatchObject({ code, offset }) }
}

describe('Bencode syntax and lossless representation', () => {
  it.each([
    ['i0e', integer('0')], ['i42e', integer('42')], ['i-42e', integer('-42')],
    ['i9007199254740993e', integer('9007199254740993')], ['0:', bytes('')],
    ['4:spam', bytes('spam')], ['6:你好', bytes('你好')], ['4:😀', bytes('😀')],
    ['le', { type: 'list', items: [] }], ['de', { type: 'dictionary', entries: [] }],
    ['l4:spam4:eggse', { type: 'list', items: [bytes('spam'), bytes('eggs')] }],
    ['d3:cow3:moo4:spam4:eggse', { type: 'dictionary', entries: [{ key: bytes('cow'), value: bytes('moo') }, { key: bytes('spam'), value: bytes('eggs') }] }],
  ])('decodes known value %s', (input, value) => {
    expect(decodeBencode(input as string, 'utf8').value).toEqual(value)
    expect(decodeBencode(Buffer.from(input as string).toString('hex'), 'hex').value).toEqual(value)
  })

  it('decodes the nested example with keys and containers included in the count', () => {
    expect(decodeBencode(BENCODE_EXAMPLE, 'utf8')).toEqual({ byteLength: 42, valueCount: 7, value: {
      type: 'dictionary', entries: [{ key: bytes('info'), value: { type: 'dictionary', entries: [
        { key: bytes('length'), value: integer('12345') }, { key: bytes('name'), value: bytes('hello.txt') },
      ] } }],
    } })
  })

  it('preserves every byte, nulls invalid UTF-8, and keeps the BOM and literal controls', () => {
    const payload = Buffer.from(Array.from({ length: 256 }, (_, i) => i))
    expect(decodeBencode('3235363a' + payload.toString('hex'), 'hex').value).toEqual({ type: 'bytes', hex: payload.toString('hex'), text: null })
    expect(decodeBencode('3:\ufeff', 'utf8').value).toEqual(bytes('\ufeff'))
    expect(decodeBencode('3: \n\0', 'utf8').value).toEqual(bytes(' \n\0'))
    expect(decodeBencode('32 3A FF 00\n', 'hex').value).toEqual({ type: 'bytes', hex: 'ff00', text: null })
    for (const hex of ['c080', 'eda080', 'f4908080', 'c3', 'efbb']) {
      expect(decodeBencode(Buffer.from(`${hex.length / 2}:`).toString('hex') + hex, 'hex').value).toMatchObject({ text: null, hex })
    }
  })

  it('sorts dictionary keys by raw bytes, handles binary and empty keys, and avoids object-key pollution', () => {
    const source = Buffer.concat([Buffer.from('d0:i0e1:'), Buffer.from([0x7f]), Buffer.from('i1e1:'), Buffer.from([0x80]), Buffer.from('i2ee')])
    const result = decodeBencode(source.toString('hex'), 'hex')
    expect(result.valueCount).toBe(7)
    expect(result.value).toMatchObject({ entries: [{ key: { hex: '' } }, { key: { hex: '7f' } }, { key: { hex: '80', text: null } }] })
    expect(decodeBencode('d9:__proto__i1ee', 'utf8').value).toEqual({ type: 'dictionary', entries: [{ key: bytes('__proto__'), value: integer('1') }] })
  })

  it('agrees with independently serialized random integers and binary strings', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.bigInt({ min: -(10n ** 150n), max: 10n ** 150n }), fc.uint8Array({ maxLength: 100 })), { maxLength: 30 }), pairs => {
      const parts = [Buffer.from('l')], items: unknown[] = []
      for (const [number, binary] of pairs) {
        const payload = Buffer.from(binary)
        parts.push(Buffer.from(`i${number}e${payload.length}:`), payload)
        const text = payload.toString('utf8')
        items.push(integer(String(number)), { type: 'bytes', hex: payload.toString('hex'), text: Buffer.from(text).equals(payload) ? text : null })
      }
      parts.push(Buffer.from('e'))
      const encoded = Buffer.concat(parts)
      expect(decodeBencode(encoded.toString('hex'), 'hex')).toEqual({ byteLength: encoded.length, valueCount: pairs.length * 2 + 1, value: { type: 'list', items } })
    }), { seed: 152, numRuns: 250 })
  })
})

describe('Bencode errors and resource limits', () => {
  it.each([
    ['', 'empty', 0], [' ', 'syntax', 0], ['e', 'syntax', 0], ['l', 'syntax', 1], ['d', 'syntax', 1],
    ['li1e', 'syntax', 4], ['d1:ae', 'syntax', 4], ['i', 'integer', 0], ['ie', 'integer', 0],
    ['i01e', 'integer', 0], ['i-0e', 'integer', 0], ['i+1e', 'integer', 0], ['i1.0e', 'integer', 0],
    ['i 1e', 'integer', 0], ['i\ufeff1e', 'integer', 0], ['i１e', 'integer', 0],
    ['01:a', 'bytes', 0], ['2:a', 'bytes', 0], ['3', 'bytes', 0], ['999999999999999999999:a', 'bytes', 0],
    ['-1:a', 'syntax', 0], ['d1:bi1e1:ai2ee', 'dictionary', 7], ['d1:ai1e1:ai2ee', 'dictionary', 7],
    ['di1ei2ee', 'dictionary', 1], ['d0:i1e0:i2ee', 'dictionary', 6], ['i1ei2e', 'trailing', 3], ['0:\n', 'trailing', 2],
    ['\ufeffi1e', 'syntax', 0], ['6:你好!', 'trailing', 8], ['2:你好', 'trailing', 4],
  ] as const)('rejects %j as %s at byte %s', (input, code, offset) => error(input, code, offset))

  it('rejects malformed hex, empty hex and unpaired UTF-16', () => {
    for (const value of ['0', '0x69', 'gg', '69\u00a03065', '69\v3065']) error(value, 'hex', 0, 'hex')
    error(' \t\r\n', 'empty', 0, 'hex')
    for (const value of ['\ud800', '\udc00', 'a\ud800a', '\ud800\ud800']) error(value, 'unicode')
  })

  it('enforces input length and encoded byte limits independently', () => {
    const source = '49994:' + 'a'.repeat(49994)
    expect(decodeBencode(source, 'utf8').byteLength).toBe(50000)
    expect(decodeBencode(Buffer.from(source).toString('hex') + ' '.repeat(20000), 'hex').byteLength).toBe(50000)
    error(' '.repeat(120001), 'inputLimit')
    error(' '.repeat(120001), 'inputLimit', 0, 'hex')
    error(source + 'a', 'byteLimit')
    error('你'.repeat(16667), 'byteLimit')
    error('00'.repeat(50001), 'byteLimit', 0, 'hex')
  })

  it('permits 1000 integer digits and rejects 1001 without numeric conversion', () => {
    expect(decodeBencode('i-' + '9'.repeat(1000) + 'e', 'utf8').value).toEqual(integer('-' + '9'.repeat(1000)))
    error('i' + '9'.repeat(1001) + 'e', 'integer')
  })

  it('bounds container nesting without counting scalar leaves as containers', () => {
    expect(decodeBencode('l'.repeat(32) + '0:' + 'e'.repeat(32), 'utf8').valueCount).toBe(33)
    expect(decodeBencode('d0:'.repeat(32) + 'i0e' + 'e'.repeat(32), 'utf8').valueCount).toBe(65)
    error('l'.repeat(33) + 'e'.repeat(33), 'depth', 32)
    error('d0:'.repeat(33) + 'i0e' + 'e'.repeat(33), 'depth', 96)
  })

  it('counts containers and dictionary keys toward the 2000 value budget', () => {
    expect(decodeBencode('l' + 'i0e'.repeat(1999) + 'e', 'utf8').valueCount).toBe(2000)
    error('l' + 'i0e'.repeat(2000) + 'e', 'nodes', 5998)
    const pairs = Array.from({ length: 999 }, (_, i) => `3:${String(i).padStart(3, '0')}i0e`).join('')
    expect(decodeBencode('d' + pairs + 'e', 'utf8').valueCount).toBe(1999)
    error('d' + pairs + '3:999i0ee', 'nodes', 7998)
  })
})
