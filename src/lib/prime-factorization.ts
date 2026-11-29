export type FactorizationErrorCode = 'empty' | 'length' | 'integer' | 'range'
export class FactorizationError extends Error {
  constructor(public code: FactorizationErrorCode) { super(code) }
}
export const FACTORIZATION_MAX = 1_000_000_000_000n
export interface PrimeFactor { prime: string; exponent: number }
export interface FactorizationResult {
  number: string
  factors: PrimeFactor[]
  divisorCount: string
  totient: string
}

/** Exact trial division: at most 499,999 odd candidates for the supported range. */
export function factorInteger(input: string): FactorizationResult {
  if (input.length > 200) throw new FactorizationError('length')
  const text = input.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (!text) throw new FactorizationError('empty')
  if (!/^[0-9]+$/.test(text)) throw new FactorizationError('integer')
  const number = BigInt(text)
  if (number < 2n || number > FACTORIZATION_MAX) throw new FactorizationError('range')
  let remainder = number, totient = number, count = 1n
  const factors: PrimeFactor[] = []
  function extract(prime: bigint) {
    let exponent = 0
    while (remainder % prime === 0n) { remainder /= prime; exponent++ }
    if (exponent) {
      factors.push({ prime: String(prime), exponent })
      count *= BigInt(exponent + 1)
      totient = totient / prime * (prime - 1n)
    }
  }
  extract(2n)
  for (let candidate = 3n; candidate * candidate <= remainder; candidate += 2n) extract(candidate)
  if (remainder > 1n) extract(remainder)
  return { number: String(number), factors, divisorCount: String(count), totient: String(totient) }
}

export function factorExpression(result: FactorizationResult, expanded = false): string {
  return result.factors.map(({ prime, exponent }) => expanded
    ? Array(exponent).fill(prime).join(' × ')
    : exponent === 1 ? prime : `${prime}^${exponent}`).join(' × ')
}
