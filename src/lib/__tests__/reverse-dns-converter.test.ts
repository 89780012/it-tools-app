import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { convertReverseDns, ReverseDnsError } from '../reverse-dns-converter'

const reverse6 = '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa.'
function error(input: string, code: string, line = 0) {
  expect(() => convertReverseDns(input)).toThrow(ReverseDnsError)
  try { convertReverseDns(input) } catch (caught) { expect(caught).toMatchObject({ code, line }) }
}

describe('reverse DNS host name conversion', () => {
  it('converts independently known IPv4 and IPv6 PTR names in both directions', () => {
    expect(convertReverseDns('192.0.2.1\n2001:db8::1')).toEqual([
      { address: '192.0.2.1', reverse: '1.2.0.192.in-addr.arpa.', version: 4 },
      { address: '2001:db8::1', reverse: reverse6, version: 6 },
    ])
    expect(convertReverseDns(`1.2.0.192.IN-ADDR.ARPA\n${reverse6.toUpperCase()}`)).toEqual(convertReverseDns('192.0.2.1\n2001:db8::1'))
  })
  it.each([
    ['::', '::'], ['::1', '::1'], ['FFFF:FFFF:FFFF:FFFF:FFFF:FFFF:FFFF:FFFF', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'],
    ['2001:0:0:1:0:0:1:1', '2001::1:0:0:1:1'], ['2001:db8:0:1:2:3:4:5', '2001:db8:0:1:2:3:4:5'],
    ['::ffff:192.0.2.128', '::ffff:c000:280'], ['1:2:3:4:5:6:192.0.2.1', '1:2:3:4:5:6:c000:201'],
    ['0.0.0.0', '0.0.0.0'], ['255.255.255.255', '255.255.255.255'],
  ])('normalizes %s to %s and round trips it', (input, address) => {
    const [result] = convertReverseDns(input)
    expect(result.address).toBe(address)
    expect(convertReverseDns(result.reverse)).toEqual([result])
  })
  it('preserves order and duplicates while skipping blanks and trimming only ASCII spaces/tabs', () => {
    expect(convertReverseDns(' \t\r\n 192.0.2.1\t\r::1\n192.0.2.1\n')).toEqual(convertReverseDns('192.0.2.1\n::1\n192.0.2.1'))
  })
  it.each([
    '192.00.2.1', '256.2.3.4', '1.2.3', '1.2.3.4.5', '-1.2.3.4', '1.2.3.4.', '0x01.2.3.4', '١.2.3.4',
    '1.2.3.4/32', '2001:db8::/32', '[::1]', 'fe80::1%eth0', 'fe80::1%25eth0', 'example.com',
    '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '1::2::3', '1:2:3:4:5:6:7::8', ':::1', ':1', '::g',
    '::ffff:192.00.2.1', '::ffff:256.0.2.1', '1.2.3.4::',
    '1.2.0.192.in-addr.arpa..', '1.2.0.192.in-addr.arpa.evil', '2.0.192.in-addr.arpa.',
    '01.2.0.192.in-addr.arpa.', '256.2.0.192.in-addr.arpa.', '1.0/24.2.192.in-addr.arpa.',
    'in-addr.arpa.', 'ip6.arpa.', '0.'.repeat(31) + 'ip6.arpa.', '0.'.repeat(33) + 'ip6.arpa.',
    '00.' + '0.'.repeat(31) + 'ip6.arpa.', 'g.' + '0.'.repeat(31) + 'ip6.arpa.',
    '192.0. 2.1', '\u00a0192.0.2.1', '192.0.2.1\u00a0', '192.0.2.1\u0000',
    '192.0.2.1 # comment', 'x'.repeat(201),
  ])('rejects unsupported or malformed entry %s with its physical line', input => {
    error(`192.0.2.1\n\n${input}`, 'entry', 3)
  })
  it.each(['', ' \t\n\r\n'])('requires at least one entry', input => error(input, 'required'))
  it('enforces inclusive batch limits including blank lines', () => {
    expect(convertReverseDns(Array(100).fill('::1').join('\n'))).toHaveLength(100)
    error(Array(101).fill('::1').join('\n'), 'lines')
    error('::1' + '\n'.repeat(100), 'lines')
    expect(convertReverseDns(' '.repeat(19997) + '::1')).toHaveLength(1)
    error(' '.repeat(19998) + '::1', 'length')
  })
  it('round trips arbitrary IPv4 bytes with reversed octets', () => {
    fc.assert(fc.property(fc.tuple(...Array.from({ length: 4 }, () => fc.integer({ min: 0, max: 255 }))), octets => {
      const address = octets.join('.')
      const [result] = convertReverseDns(address)
      expect(result.reverse).toBe(`${[...octets].reverse().join('.')}.in-addr.arpa.`)
      expect(convertReverseDns(result.reverse)[0].address).toBe(address)
    }))
  })
  it('reverses each IPv6 nibble exactly, preserving all 128 bits', () => {
    fc.assert(fc.property(fc.bigInt({ min: 0n, max: (1n << 128n) - 1n }), value => {
      const hex = value.toString(16).padStart(32, '0')
      const [result] = convertReverseDns(hex.match(/.{4}/g)!.join(':'))
      const reconstructed = result.reverse.slice(0, -10).split('.').reverse().join('')
      expect(BigInt('0x' + reconstructed)).toBe(value)
      expect(convertReverseDns(result.reverse)).toEqual([result])
    }))
  })
})
