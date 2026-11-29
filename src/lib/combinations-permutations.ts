export type CountingField = 'n' | 'k'
export class CountingError extends Error {
  constructor(public code: 'length' | 'integer' | 'range', public field: CountingField, public max: number) { super(code) }
}
export interface CountingResult {
  n: string
  k: string
  repetition: boolean
  combinations: string
  permutations: string
}

function parseInteger(input: string, field: CountingField, max: number): number {
  if (input.length > 100) throw new CountingError('length', field, max)
  const value = input.replace(/^[ \t]+|[ \t]+$/g, '')
  if (!value || /[^0-9]/.test(value)) throw new CountingError('integer', field, max)
  const number = Number(value)
  if (number > max) throw new CountingError('range', field, max)
  return number
}

function choose(n: number, k: number): bigint {
  let value = 1n
  const steps = Math.min(k, n - k)
  for (let i = 1; i <= steps; i++) value = value * BigInt(n - steps + i) / BigInt(i)
  return value
}

/** Exact counts for k selections from n distinct options; no enumeration or floating-point factorials. */
export function countSelections(nInput: string, kInput: string, repetition: boolean): CountingResult {
  const n = parseInteger(nInput, 'n', 1_000_000)
  const k = parseInteger(kInput, 'k', 1_000)
  let combinations = 1n, permutations = 1n
  if (k > 0) {
    if (n === 0 || (!repetition && k > n)) {
      combinations = 0n; permutations = 0n
    } else if (repetition) {
      combinations = choose(n + k - 1, k)
      permutations = BigInt(n) ** BigInt(k)
    } else {
      combinations = choose(n, k)
      for (let i = 0; i < k; i++) permutations *= BigInt(n - i)
    }
  }
  return { n: String(n), k: String(k), repetition, combinations: String(combinations), permutations: String(permutations) }
}
