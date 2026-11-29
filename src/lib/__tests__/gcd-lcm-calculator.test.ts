import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { calculateGcdLcm, GcdLcmError } from '../gcd-lcm-calculator'

describe('GCD and LCM of integer lists', () => {
  it.each([
    ['48\n-180\n120', ['48', '-180', '120'], '12', '720'],
    ['0\n0', ['0', '0'], '0', '0'],
    ['-18\n0\n24', ['-18', '0', '24'], '6', '0'],
    ['-7\n+13', ['-7', '13'], '1', '91'],
    ['-12\n12\n-12', ['-12', '12', '-12'], '12', '12'],
    [' \t+00024\t \r\n\r\n-00018\r-0', ['24', '-18', '0'], '6', '0'],
    ['9007199254740993\n18014398509481986', ['9007199254740993', '18014398509481986'], '9007199254740993', '18014398509481986'],
    ['9'.repeat(100) + '\n' + '9'.repeat(100), ['9'.repeat(100), '9'.repeat(100)], '9'.repeat(100), '9'.repeat(100)],
  ])('computes %s exactly', (input, numbers, gcd, lcm) => {
    expect(calculateGcdLcm(input)).toEqual({ numbers, gcd, lcm })
  })

  it.each([
    ['', 'count', 0], [' \t\n', 'count', 0], ['1', 'count', 0],
    ['1\n\n1.5', 'integer', 3], ['1\n1e3', 'integer', 2], ['1\n0xff', 'integer', 2],
    ['1\n1,000', 'integer', 2], ['1\n1 2', 'integer', 2], ['1\n+', 'integer', 2],
    ['1\n--2', 'integer', 2], ['1\n１２', 'integer', 2], ['1\n٢', 'integer', 2],
    ['1\n\u00a02', 'integer', 2], ['1\n2\u0000', 'integer', 2], ['\ufeff1\n2', 'integer', 1],
    ['1\n-' + '0'.repeat(101), 'digits', 2], ['1\n0\nbad', 'integer', 3],
    ['1\n2' + '\n'.repeat(49), 'lines', 0], [' '.repeat(12001), 'length', 0],
  ])('rejects malformed or oversized input %#', (input, code, line) => {
    try { calculateGcdLcm(input); expect.fail('Expected validation error') }
    catch (error) { expect(error).toBeInstanceOf(GcdLcmError); expect(error).toMatchObject({ code, line }) }
  })

  it('accepts exact input and physical line limits', () => {
    expect(calculateGcdLcm(' '.repeat(11997) + '1\n2').lcm).toBe('2')
    expect(calculateGcdLcm(['2', '4', ...Array(48).fill('')].join('\n')).gcd).toBe('2')
    expect(calculateGcdLcm(Array(50).fill('-0012').join('\n')).numbers).toHaveLength(50)
  })

  it('preserves exact large coprime products and bounds a full batch', () => {
    const a = 10n ** 99n, b = a - 1n
    expect(calculateGcdLcm(`${a}\n${b}`)).toMatchObject({ gcd: '1', lcm: String(a * b) })
    const numbers = Array.from({ length: 50 }, (_, i) => a + BigInt(i * 2 + 1))
    const result = calculateGcdLcm(numbers.join('\n'))
    expect(result.gcd).toBe('1')
    expect(result.lcm.length).toBeGreaterThan(4000)
    expect(result.lcm.length).toBeLessThanOrEqual(5000)
    for (const n of numbers) expect(BigInt(result.lcm) % n).toBe(0n)
  })

  it('matches independent exhaustive divisors and multiples for random small lists', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -12, max: 12 }), { minLength: 2, maxLength: 6 }), values => {
      const magnitudes = values.map(Math.abs), max = Math.max(...magnitudes)
      let gcd = 0
      for (let d = 1; d <= max; d++) if (magnitudes.every(n => n % d === 0)) gcd = d
      let lcm = 0
      if (!magnitudes.includes(0)) {
        lcm = max
        while (!magnitudes.every(n => lcm % n === 0)) lcm += max
      }
      const result = calculateGcdLcm(values.join('\n'))
      expect(result).toEqual({ numbers: values.map(n => String(n === 0 ? 0 : n)), gcd: String(gcd), lcm: String(lcm) })
      expect(calculateGcdLcm([...values].reverse().join('\n'))).toMatchObject({ gcd: result.gcd, lcm: result.lcm })
    }), { numRuns: 300, seed: 144 })
  })
})
