import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { inspectUlids, UlidError } from '../ulid-inspector'

const zero = '0'.repeat(26), max = `7${'Z'.repeat(25)}`
function error(input: string, code: string, line = 0) {
  try { inspectUlids(input); expect.unreachable('Expected invalid input') }
  catch (caught) { expect(caught).toBeInstanceOf(UlidError); expect(caught).toMatchObject({ code, line }) }
}
describe('ULID batch inspection', () => {
  it('decodes the epoch, one millisecond, and the timestamp/randomness boundary exactly', () => {
    expect(inspectUlids(zero)[0]).toEqual({ line: 1, ulid: zero, timestampMs: '0', utc: '1970-01-01T00:00:00.000Z', randomnessHex: '0'.repeat(20), hex: '0'.repeat(32) })
    expect(inspectUlids(`0000000001${'0'.repeat(16)}`)[0]).toMatchObject({ timestampMs: '1', utc: '1970-01-01T00:00:00.001Z', hex: '000000000001' + '0'.repeat(20) })
    expect(inspectUlids(`${'0'.repeat(10)}${'Z'.repeat(16)}`)[0]).toMatchObject({ timestampMs: '0', randomnessHex: 'F'.repeat(20) })
    expect(inspectUlids(`${'0'.repeat(25)}1`)[0]).toMatchObject({ timestampMs: '0', randomnessHex: '0'.repeat(19) + '1' })
  })
  it('accepts the largest 128-bit value and expanded ISO year', () => {
    expect(inspectUlids(max)[0]).toMatchObject({ timestampMs: '281474976710655', utc: '+010889-08-02T05:31:50.655Z', hex: 'F'.repeat(32), randomnessHex: 'F'.repeat(20) })
  })
  it('matches independently constructed 128-bit values', () => {
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
    fc.assert(fc.property(fc.uint8Array({ minLength: 16, maxLength: 16 }), bytes => {
      const binary = '00' + Array.from(bytes, n => n.toString(2).padStart(8, '0')).join('')
      const id = binary.match(/.{5}/g)!.map(group => alphabet[parseInt(group, 2)]).join('')
      const expectedHex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase()
      const timestamp = Array.from(bytes.slice(0, 6)).reduce((sum, n) => sum * 256 + n, 0)
      expect(inspectUlids(id)[0]).toMatchObject({ ulid: id, timestampMs: String(timestamp), utc: new Date(timestamp).toISOString(), hex: expectedHex, randomnessHex: expectedHex.slice(12) })
    }), { seed: 154, numRuns: 300 })
  })
  it('preserves order, duplicates and physical line numbers across newline styles', () => {
    const rows = inspectUlids(`\t ${max.toLowerCase()} \t\r\n\r${zero}\n${max}`)
    expect(rows.map(row => [row.line, row.ulid])).toEqual([[1, max], [3, zero], [4, max]])
  })
  it('accepts exactly 100 lines and 10000 UTF-16 units', () => {
    expect(inspectUlids(Array(100).fill(zero).join('\n'))).toHaveLength(100)
    expect(inspectUlids(' '.repeat(10000 - 26) + zero)).toHaveLength(1)
  })
  it.each(['', ' \t\r\n'])('rejects empty batches %j', input => error(input, 'empty'))
  it('enforces physical lines and length before parsing', () => {
    error(' '.repeat(10001), 'length')
    error(Array(101).fill(zero).join('\n'), 'lines')
    error('\n'.repeat(100), 'lines')
  })
  it.each(['I', 'L', 'O', 'U', 'i', 'l', 'o', 'u', '-', '*', '=', '!', ' ', '\t', '\v', '\0', '０', 'é', 'ſ', '😀'])('rejects forbidden character %j', char => {
    error('0'.repeat(25) + char, 'format', 1)
  })
  it.each([zero.slice(1), zero + '0', '\u00a0' + zero, zero + '\u00a0', '0x' + zero, zero + ',', '0'.repeat(24) + 'ß'])('rejects malformed identifiers %j', input => error(input, 'format', 1))
  it.each(['8', '9', 'A', 'z'])('rejects 130-bit Base32 overflow starting with %s', first => error(first + '0'.repeat(25), 'overflow', 1))
  it('rejects the whole batch with the original failing line, including after valid rows', () => {
    error(`${zero}\n\ninvalid\n${max}`, 'format', 3)
    error(`${zero}\n8${'0'.repeat(25)}`, 'overflow', 2)
  })
})
