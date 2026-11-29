export type GcdLcmErrorCode = 'length' | 'lines' | 'count' | 'integer' | 'digits'
export class GcdLcmError extends Error {
  constructor(public code: GcdLcmErrorCode, public line = 0) { super(code) }
}
export interface GcdLcmResult { numbers: string[]; gcd: string; lcm: string }
const abs = (n: bigint) => n < 0n ? -n : n

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b]
  return a
}

/** Euclidean reduction over nonnegative BigInts; validate every line before computing. */
export function calculateGcdLcm(input: string): GcdLcmResult {
  if (input.length > 12000) throw new GcdLcmError('length')
  const lines = input.split(/\r\n|\r|\n/)
  if (lines.length > 50) throw new GcdLcmError('lines')
  const numbers: bigint[] = []
  lines.forEach((raw, index) => {
    const value = raw.replace(/^[ \t]+|[ \t]+$/g, '')
    if (!value) return
    if (!/^[+-]?[0-9]+$/.test(value)) throw new GcdLcmError('integer', index + 1)
    if (value.replace(/^[+-]/, '').length > 100) throw new GcdLcmError('digits', index + 1)
    numbers.push(BigInt(value))
  })
  if (numbers.length < 2) throw new GcdLcmError('count')
  let common = 0n, multiple = 1n
  for (const number of numbers) {
    const n = abs(number)
    common = gcd(common, n)
    multiple = multiple === 0n || n === 0n ? 0n : multiple / gcd(multiple, n) * n
  }
  return { numbers: numbers.map(String), gcd: String(common), lcm: String(multiple) }
}
