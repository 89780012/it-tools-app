import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { CidrSubtractionError, MAX_SUBTRACTION_INPUT, subtractIpv4Cidrs as subtract } from '../ipv4-cidr-subtractor'
import { aggregateIpv4Cidrs } from '../ipv4-cidr-aggregator'

describe('IPv4 CIDR set subtraction', () => {
  it('subtracts a subnet and a single host with exact counts', () => {
    expect(subtract('192.168.0.0/24', '192.168.0.64/26\n192.168.0.200')).toEqual({
      cidrs: ['192.168.0.0/26', '192.168.0.128/26', '192.168.0.192/29', '192.168.0.201/32', '192.168.0.202/31', '192.168.0.204/30', '192.168.0.208/28', '192.168.0.224/27'],
      output: '192.168.0.0/26\n192.168.0.128/26\n192.168.0.192/29\n192.168.0.201/32\n192.168.0.202/31\n192.168.0.204/30\n192.168.0.208/28\n192.168.0.224/27',
      baseCount: 256, removedCount: 65, remainingCount: 191, blockCount: 8, normalizedCount: 0,
    })
  })
  it('counts the entire IPv4 space exactly without address enumeration', () => {
    expect(subtract('0.0.0.0/0', '')).toMatchObject({ output: '0.0.0.0/0', baseCount: 4294967296, remainingCount: 4294967296 })
    const result = subtract('0.0.0.0/0', '0.0.0.0\n255.255.255.255')
    expect(result).toMatchObject({ remainingCount: 4294967294, removedCount: 2, blockCount: 62 })
    expect(aggregateIpv4Cidrs(result.output).output).toBe(result.output)
  })
  it('allows a completely empty result and handles the upper address boundary', () => {
    expect(subtract('255.255.255.255', '0.0.0.0/0')).toMatchObject({ output: '', cidrs: [], removedCount: 1, remainingCount: 0, blockCount: 0 })
    expect(subtract('255.255.255.254/31', '255.255.255.254')).toMatchObject({ output: '255.255.255.255/32' })
  })
  it('merges duplicates and overlaps in both sets and ignores outside exclusions', () => {
    expect(subtract('10.0.0.128/25\n10.0.0.0/25\n10.0.0.0/24', '10.0.0.64/26\n10.0.0.64/27\n192.0.2.0/24')).toMatchObject({
      output: '10.0.0.0/26\n10.0.0.128/25', baseCount: 256, remainingCount: 192, removedCount: 64,
    })
  })
  it('supports an exclusion spanning multiple disjoint base networks', () => {
    expect(subtract('10.0.0.0/24\n10.0.2.0/24\n11.0.0.0/24', '10.0.0.0/8').output).toBe('11.0.0.0/24')
  })
  it('normalizes host bits, trims lines and accepts CRLF, CR and blanks', () => {
    expect(subtract(' \r\n192.0.2.99/24\r\n', '192.0.2.65/26\r\r192.0.2.65/26')).toMatchObject({
      output: '192.0.2.0/26\n192.0.2.128/25', normalizedCount: 3, remainingCount: 192,
    })
  })
  it('treats an empty exclusion as the identity and aggregates adjacent blocks', () => {
    expect(subtract('10.0.0.1\n10.0.0.0', ' \n ')).toMatchObject({ output: '10.0.0.0/31', normalizedCount: 0 })
  })
  it.each(['256.1.1.1', '1.2.3', '01.2.3.4', '1.2.3.4/33', '1.2.3.4/-1', '1.2.3.4/01', '1.2.3.4/24/1', '1.2.3.4/', '1.2.3.4 /24', '1.2.3.4-1.2.3.5', '1.2.3.4 # note', '::1', '１.2.3.4', '1.2.3.4/255.255.255.0'])('rejects invalid address syntax: %s', value => {
    expect(() => subtract(value, '')).toThrow(CidrSubtractionError)
    try { subtract('0.0.0.0/0', '\n' + value); expect.fail('Expected rejection') } catch (error) {
      expect(error).toMatchObject({ code: 'invalid', field: 'exclude', line: 2 })
    }
  })
  it('requires a base and links limits to the responsible field', () => {
    expect(() => subtract('\n ', '')).toThrow('required')
    for (const field of ['base', 'exclude'] as const) {
      for (const [value, code] of [[' '.repeat(MAX_SUBTRACTION_INPUT + 1), 'inputLimit'], ['\n'.repeat(256), 'lineLimit']]) {
        try { subtract(field === 'base' ? value : '0.0.0.0/0', field === 'exclude' ? value : ''); expect.fail('Expected rejection') }
        catch (error) { expect(error).toMatchObject({ code, field }) }
      }
    }
  })
  it('accepts exact character and line boundaries', () => {
    expect(subtract('0.0.0.0/0' + ' '.repeat(MAX_SUBTRACTION_INPUT - 9), '').remainingCount).toBe(4294967296)
    expect(subtract(Array(256).fill('0.0.0.0/0').join('\n'), Array(256).fill('255.255.255.255').join('\n')).remainingCount).toBe(4294967295)
  })
  it('agrees with an independent per-address set model for 200 generated network sets', () => {
    const entry = fc.record({ start: fc.integer({ min: 0, max: 255 }), prefix: fc.integer({ min: 24, max: 32 }) })
    const list = fc.array(entry, { minLength: 1, maxLength: 20 })
    const encode = (items: { start: number; prefix: number }[]) => items.map(({ start, prefix }) => `192.0.2.${start}/${prefix}`).join('\n')
    const addresses = (items: { start: number; prefix: number }[]) => {
      const set = new Set<number>()
      for (const { start, prefix } of items) {
        const size = 2 ** (32 - prefix), first = start - start % size
        for (let address = first; address < first + size; address++) set.add(address)
      }
      return set
    }
    fc.assert(fc.property(list, fc.array(entry, { maxLength: 20 }), (base, exclude) => {
      const a = addresses(base), b = addresses(exclude), expected = [...a].filter(value => !b.has(value)).sort((x, y) => x - y)
      const result = subtract(encode(base), encode(exclude))
      const decoded = result.cidrs.map(cidr => { const [ip, prefix] = cidr.split('/'); return { start: Number(ip.split('.')[3]), prefix: Number(prefix) } })
      expect([...addresses(decoded)].sort((x, y) => x - y)).toEqual(expected)
      expect(result.remainingCount).toBe(expected.length)
      expect(result.removedCount + result.remainingCount).toBe(a.size)
      if (result.output) expect(aggregateIpv4Cidrs(result.output).output).toBe(result.output)
    }), { numRuns: 200 })
  })
})
