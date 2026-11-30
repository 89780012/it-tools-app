export type RootField = 'value' | 'degree'
export class IntegerRootError extends Error {
  constructor(public field: RootField, public code: 'length' | 'integer' | 'digits' | 'range') { super(code) }
}
export interface IntegerRootResult {
  value: string
  degree: number
  root: string
  power: string
  remainder: string
  perfect: boolean
}

function parse(input: string, field: RootField): bigint {
  if (input.length > (field === 'value' ? 1200 : 100)) throw new IntegerRootError(field, 'length')
  const text = input.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (!/^[0-9]+$/.test(text)) throw new IntegerRootError(field, 'integer')
  // Count leading zeros too, so the documented input limit is unambiguous.
  if (field === 'value' && text.length > 1000) throw new IntegerRootError(field, 'digits')
  const number = BigInt(text)
  if (field === 'degree' && (number < 2n || number > 100n)) throw new IntegerRootError(field, 'range')
  return number
}

/** Returns the unique r >= 0 with r^n <= value < (r + 1)^n, using only exact integers. */
export function calculateIntegerRoot(valueInput: string, degreeInput: string): IntegerRootResult {
  const value = parse(valueInput, 'value'), degree = parse(degreeInput, 'degree')
  let low = 0n
  // This strict upper bound keeps intermediate powers close to the input size.
  let high = 1n << BigInt(Math.ceil(value.toString(2).length / Number(degree)))
  while (high - low > 1n) {
    const middle = (low + high) >> 1n
    if (middle ** degree <= value) low = middle
    else high = middle
  }
  const power = low ** degree, remainder = value - power
  return { value: value.toString(), degree: Number(degree), root: low.toString(), power: power.toString(), remainder: remainder.toString(), perfect: remainder === 0n }
}
