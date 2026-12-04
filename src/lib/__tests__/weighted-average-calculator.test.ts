import { describe, expect, it } from 'vitest'
import {
  calculateWeightedAverage, formatWeightedDecimal,
  WEIGHTED_AVERAGE_MAX_LENGTH, WEIGHTED_AVERAGE_MAX_LINES,
} from '../weighted-average-calculator'

describe('calculateWeightedAverage', () => {
  it('combines differently weighted values and reports their total weight and count', () => {
    expect(calculateWeightedAverage('80 2\n90 3\n100 5')).toEqual({
      ok: true, average: 93_000_000n, totalWeight: 10_000_000n, count: 3,
    })
    expect(calculateWeightedAverage('80 20\n90 30\n100 50')).toMatchObject({ average: 93_000_000n })
  })

  it('accepts mixed delimiters, localized decimals, negative values and zero weights', () => {
    expect(calculateWeightedAverage('  −١٫٢٥ ؛ ٢，５\r\n\r\n＋२,७५\t١٫٥\r1000000000;0')).toEqual({
      ok: true, average: 250_000n, totalWeight: 4_000_000n, count: 3,
    })
  })

  it('sums large cancelling products without dropping a micro-unit contribution', () => {
    expect(calculateWeightedAverage('1000000000 1000000000\n-999999999.999999 1000000000')).toEqual({
      ok: true, average: 1n, totalWeight: 2_000_000_000_000_000n, count: 2,
    })
  })

  it.each([
    ['-.000001 1\n0 1', -1n], ['.000001 1\n0 1', 1n],
    ['-.000001 1\n0 2', 0n], ['0 1\n1 2', 666_667n],
  ])('rounds %j to six decimal places, with exact ties rounded away from zero', (input, average) => {
    expect(calculateWeightedAverage(input)).toMatchObject({ ok: true, average })
  })

  it.each([
    ['\n\t', { error: 'empty' }], ['0 0\n1 -0', { error: 'zeroWeight' }],
    ['1;2;3', { error: 'pair', line: 1 }], ['1;;2', { error: 'pair', line: 1 }],
    ['1,2', { error: 'pair', line: 1 }], ['1 1\r\n\r\n4 -1', { error: 'weight', line: 3 }],
    ['1 NaN', { error: 'weight', line: 1 }], ['1 1000000000.000001', { error: 'weight', line: 1 }],
    ['1000000000.000001 1', { error: 'value', line: 1 }], ['1e2 1', { error: 'value', line: 1 }],
    ['1.2345678 1', { error: 'value', line: 1 }], ['1,000,000 1', { error: 'value', line: 1 }],
    ['1 1\nwrong 5\n4 -1', { error: 'value', line: 2 }],
  ])('rejects malformed input %j at its first error', (input, error) => {
    expect(calculateWeightedAverage(input)).toEqual({ ok: false, ...error })
  })

  it('enforces character and physical line limits, including blank lines', () => {
    const longest = '5 1'.padEnd(WEIGHTED_AVERAGE_MAX_LENGTH)
    expect(calculateWeightedAverage(longest)).toMatchObject({ ok: true, average: 5_000_000n })
    expect(calculateWeightedAverage(`${longest} `)).toEqual({ ok: false, error: 'length' })
    const batch = Array.from({ length: WEIGHTED_AVERAGE_MAX_LINES }, () => '1000000000 1000000000').join('\n')
    expect(calculateWeightedAverage(batch)).toEqual({
      ok: true, average: 1_000_000_000_000_000n, totalWeight: 1_000_000_000_000_000_000n, count: 1000,
    })
    expect(calculateWeightedAverage(`${batch}\n`)).toEqual({ ok: false, error: 'lines' })
  })
})

describe('formatWeightedDecimal', () => {
  it('keeps a fractional micro-unit at large magnitudes and preserves a sign below one', () => {
    expect(formatWeightedDecimal(999_000_000_000_000_001n, 'en')).toBe('999,000,000,000.000001')
    expect(formatWeightedDecimal(-1n, 'en')).toBe('-0.000001')
    expect(formatWeightedDecimal(1_230_000n, 'de')).toBe('1,23')
    expect(formatWeightedDecimal(10_000_000n, 'en')).toBe('10')
    expect(formatWeightedDecimal(-250_000n, 'ar')).toBe(new Intl.NumberFormat('ar').format(-0.25))
  })
})
