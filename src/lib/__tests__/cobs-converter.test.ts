import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { convertCobs, CobsError, COBS_MAX_PACKET } from '../cobs-converter'

const hex = (bytes: number[]) => bytes.map(n => n.toString(16).padStart(2, '0').toUpperCase()).join(' ')
const repeat = (n: number) => Array(n).fill('AB').join(' ')
describe('standard COBS packets without delimiters', () => {
  it.each([
    ['', '01'], ['00', '01 01'], ['00 00', '01 01 01'], ['11 22', '03 11 22'],
    ['11 00', '02 11 01'], ['00 11', '01 02 11'],
    ['11 22 00 33 00 00 44', '03 11 22 02 33 01 02 44'],
    [repeat(253), `FE ${repeat(253)}`], [repeat(254), `FF ${repeat(254)}`],
    [repeat(255), `FF ${repeat(254)} 02 AB`],
    [repeat(508), `FF ${repeat(254)} FF ${repeat(254)}`],
    [`${repeat(254)} 00`, `FF ${repeat(254)} 01 01`],
    [`00 ${repeat(254)}`, `01 FF ${repeat(254)}`],
    [`${repeat(253)} 00`, `FE ${repeat(253)} 01`],
  ])('matches known packet vector %s', (payload, packet) => {
    expect(convertCobs(payload, 'encode').hex).toBe(packet)
    expect(convertCobs(packet, 'decode').hex).toBe(payload)
  })
  it('accepts the optional final empty block after FF without adding a zero', () => {
    expect(convertCobs(`FF ${repeat(254)} 01`, 'decode').hex).toBe(repeat(254))
    expect(convertCobs(`FF ${repeat(254)} 01 01`, 'decode').hex).toBe(`${repeat(254)} 00`)
  })
  it('round trips seeded binary data and obeys overhead and zero-free invariants', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 255 }), { maxLength: 20000 }), bytes => {
      const encoded = convertCobs(hex(bytes), 'encode')
      expect(encoded.hex.split(' ')).not.toContain('00')
      expect(encoded.outputBytes).toBeLessThanOrEqual(bytes.length + Math.floor(bytes.length / 254) + 1)
      expect(encoded.inputBytes).toBe(bytes.length)
      expect(convertCobs(encoded.hex, 'decode')).toEqual({ hex: hex(bytes), inputBytes: encoded.outputBytes, outputBytes: bytes.length })
    }), { seed: 153, numRuns: 300 })
  })
  it('handles maximum payloads, encoded overhead and all byte values', () => {
    for (const input of [repeat(20000), Array(20000).fill('00').join(' '), hex(Array.from({length:20000}, (_,i) => i % 256))]) {
      const encoded = convertCobs(input, 'encode')
      expect(convertCobs(encoded.hex, 'decode').hex).toBe(input)
    }
    expect(convertCobs(repeat(20000), 'encode').outputBytes).toBe(COBS_MAX_PACKET)
  })
  it('accepts ASCII whitespace and lowercase, including empty whitespace input', () => {
    expect(convertCobs('\t aB\r\n00 ff ', 'encode').hex).toBe('02 AB 02 FF')
    expect(convertCobs(' '.repeat(65000), 'encode').hex).toBe('01')
    expect(convertCobs(' '.repeat(64998) + '01', 'decode').outputBytes).toBe(0)
  })
  it.each(['0', 'abc', '0x12', 'gg', '01,02', '01:02', '-1', '١٢', '\u00a001', '01\v02', '01\0', '😀'])('rejects malformed hexadecimal %j', input => {
    for (const mode of ['encode', 'decode'] as const) expect(() => convertCobs(input, mode)).toThrowError(new CobsError('hex'))
  })
  it.each([
    [' '.repeat(65001), 'encode', 'length'], ['00'.repeat(20001), 'encode', 'bytes'],
    ['01'.repeat(COBS_MAX_PACKET + 1), 'decode', 'bytes'],
    ['', 'decode', 'empty'], [' \n', 'decode', 'empty'], ['00', 'decode', 'zero'],
    ['01 00', 'decode', 'zero'], ['02 00', 'decode', 'zero'],
    ['02', 'decode', 'truncated'], ['03 11', 'decode', 'truncated'],
    [`FF ${repeat(253)}`, 'decode', 'truncated'], ['02 AA 02', 'decode', 'truncated'],
    ['01'.repeat(20002), 'decode', 'decodedSize'],
  ] as const)('rejects invalid or oversized packet (%s, %s)', (input, mode, code) => {
    try { convertCobs(input, mode); expect.unreachable() }
    catch (error) { expect(error).toBeInstanceOf(CobsError); expect(error).toMatchObject({ code }) }
  })
})
