import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { factorInteger, factorExpression, FactorizationError } from '../prime-factorization'

function reject(input: string, code: FactorizationError['code']) {
  expect(() => factorInteger(input)).toThrow(FactorizationError)
  try { factorInteger(input) } catch (error) { expect(error).toMatchObject({ code }) }
}
function isPrime(n: number): boolean {
  if (n < 2) return false
  if (n % 2 === 0) return n === 2
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false
  return true
}
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a

describe('exact bounded integer factorization', () => {
  it('returns the complete factorization and arithmetic functions for 360', () => {
    const result = factorInteger('360')
    expect(result).toEqual({ number: '360', factors: [{ prime: '2', exponent: 3 }, { prime: '3', exponent: 2 }, { prime: '5', exponent: 1 }], divisorCount: '24', totient: '96' })
    expect(factorExpression(result)).toBe('2^3 × 3^2 × 5')
    expect(factorExpression(result, true)).toBe('2 × 2 × 2 × 3 × 3 × 5')
  })
  it.each([
    ['2', [['2', 1]], '2', '1'],
    ['97', [['97', 1]], '2', '96'],
    ['1024', [['2', 10]], '11', '512'],
    ['1000000000000', [['2', 12], ['5', 12]], '169', '400000000000'],
    ['999966000289', [['999983', 2]], '3', '999965000306'],
    ['999999999989', [['999999999989', 1]], '2', '999999999988'],
  ] as const)('handles boundary and difficult factorization %s', (input, factors, divisorCount, totient) => {
    const result = factorInteger(input)
    expect(result.factors.map(f => [f.prime, f.exponent])).toEqual(factors)
    expect(result.divisorCount).toBe(divisorCount); expect(result.totient).toBe(totient)
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })
  it('normalizes leading zeros and surrounding ASCII whitespace, including the length boundary', () => {
    expect(factorInteger(' \t\r\n000360\n ')).toEqual(factorInteger('360'))
    expect(factorInteger('0'.repeat(199) + '2').number).toBe('2')
    expect(factorInteger(' '.repeat(199) + '2').number).toBe('2')
    reject('0'.repeat(200) + '2', 'length')
    reject(' '.repeat(200) + '2', 'length')
  })
  it.each(['', ' \t\r\n'])('rejects empty input %j', input => reject(input, 'empty'))
  it.each(['0', '1', '000', '1000000000001', '9'.repeat(200)])('rejects unsupported integer %s', input => reject(input, 'range'))
  it.each(['-2', '+2', '2.0', '1e3', '0x10', '2_000', '1,000', '1 000', '2\n3', '٢', '２', '2\u00a0', '\uFEFF2', '\ud800', '2\0'])('rejects invalid syntax %j', input => reject(input, 'integer'))
  it('matches brute force divisor and coprime counts for every integer through 200', () => {
    for (let n = 2; n <= 200; n++) {
      const result = factorInteger(String(n))
      let divisors = 0, coprimes = 0
      for (let d = 1; d <= n; d++) {
        if (n % d === 0) divisors++
        if (gcd(n, d) === 1) coprimes++
      }
      expect(result.divisorCount).toBe(String(divisors))
      expect(result.totient).toBe(String(coprimes))
    }
  })
  it('reconstructs 150 generated integers using increasing, genuinely prime factors', () => {
    fc.assert(fc.property(fc.integer({ min: 2, max: 100_000_000 }), n => {
      const result = factorInteger(String(n))
      let product = 1n, previous = 1
      for (const { prime, exponent } of result.factors) {
        expect(isPrime(Number(prime))).toBe(true)
        expect(Number(prime)).toBeGreaterThan(previous)
        expect(Number.isInteger(exponent) && exponent > 0).toBe(true)
        product *= BigInt(prime) ** BigInt(exponent)
        previous = Number(prime)
      }
      expect(product).toBe(BigInt(n))
    }), { numRuns: 150 })
  })
})
