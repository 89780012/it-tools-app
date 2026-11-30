import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { calculateIntegerRoot, IntegerRootError } from '../integer-root'

describe('exact integer nth roots', () => {
  it.each([
    ['0', '2', '0', '0'], ['0', '100', '0', '0'], ['1', '100', '1', '0'],
    ['2', '2', '1', '1'], ['8', '3', '2', '0'], ['9', '3', '2', '1'],
    ['15', '2', '3', '6'], ['16', '2', '4', '0'], ['17', '2', '4', '1'],
    ['18446744073709551616', '2', '4294967296', '0'],
    ['123456789012345678901234567890', '3', '4979338592', '25864114391544597202'],
  ])('calculates N=%s, degree=%s', (value, degree, root, remainder) => {
    const result = calculateIntegerRoot(value, degree)
    expect(result).toEqual({ value, degree: Number(degree), root, remainder, power: (BigInt(value) - BigInt(remainder)).toString(), perfect: remainder === '0' })
  })

  it('agrees with exhaustive enumeration for small inputs and every degree', () => {
    for (let n = 2; n <= 100; n++) for (let value = 0n; value <= 100n; value++) {
      let root = 0n
      while ((root + 1n) ** BigInt(n) <= value) root++
      expect(calculateIntegerRoot(String(value), String(n)).root).toBe(String(root))
    }
  })

  it('satisfies both bounding inequalities and exact reconstruction for large random inputs', () => {
    fc.assert(fc.property(fc.bigInt({ min: 0n, max: 10n ** 1000n - 1n }), fc.integer({ min: 2, max: 100 }), (value, degree) => {
      const result = calculateIntegerRoot(String(value), String(degree))
      const root = BigInt(result.root), power = root ** BigInt(degree)
      expect(power).toBeLessThanOrEqual(value)
      expect((root + 1n) ** BigInt(degree)).toBeGreaterThan(value)
      expect(power + BigInt(result.remainder)).toBe(value)
      expect(result.perfect).toBe(power === value)
    }), { seed: 150, numRuns: 120 })
  })

  it.each([2, 3, 7, 50, 100])('handles perfect powers and adjacent integers at degree %s', degree => {
    const root = 123456789n, power = root ** BigInt(degree)
    expect(calculateIntegerRoot(String(power), String(degree))).toMatchObject({ root: String(root), perfect: true, remainder: '0' })
    expect(calculateIntegerRoot(String(power - 1n), String(degree)).root).toBe(String(root - 1n))
    expect(calculateIntegerRoot(String(power + 1n), String(degree))).toMatchObject({ root: String(root), remainder: '1', perfect: false })
  })

  it('handles 1000 digits, maximum whitespace allowance and normalizes leading zeros', () => {
    expect(calculateIntegerRoot('9'.repeat(1000), '2').root).toBe('9'.repeat(500))
    const root = '1' + '0'.repeat(333)
    expect(calculateIntegerRoot('1' + '0'.repeat(999), '3')).toMatchObject({ root, perfect: true })
    expect(calculateIntegerRoot(' '.repeat(100) + '0'.repeat(999) + '1' + '\t'.repeat(100), '0'.repeat(98) + '02')).toMatchObject({ value: '1', degree: 2, root: '1' })
    expect(calculateIntegerRoot('\r\n\t 00081 \t\n', ' \t004\r\n')).toMatchObject({ value: '81', degree: 4, root: '3' })
  })

  it.each(['', ' ', '-1', '+1', '1.0', '1e3', '1,000', '1_000', '0x10', 'NaN', 'Infinity', '١', '１', '1 2', '1\n2', '\u00a01', '1\u0000'])('rejects invalid numeric input %j in both fields', value => {
    for (const field of ['value', 'degree'] as const) {
      try { calculateIntegerRoot(field === 'value' ? value : '8', field === 'degree' ? value : '3'); expect.unreachable() }
      catch (error) { expect(error).toBeInstanceOf(IntegerRootError); expect(error).toMatchObject({ field, code: 'integer' }) }
    }
  })

  it.each([
    ['0'.repeat(1001), '2', 'value', 'digits'], ['9'.repeat(1001), '2', 'value', 'digits'],
    [' '.repeat(1201), '2', 'value', 'length'], ['1', '0'.repeat(101), 'degree', 'length'],
    ['1', '0', 'degree', 'range'], ['1', '1', 'degree', 'range'],
    ['1', '101', 'degree', 'range'], ['1', '9'.repeat(100), 'degree', 'range'],
  ])('enforces bounds for %s / %s', (value, degree, field, code) => {
    try { calculateIntegerRoot(value, degree); expect.unreachable() }
    catch (error) { expect(error).toBeInstanceOf(IntegerRootError); expect(error).toMatchObject({ field, code }) }
  })
})
