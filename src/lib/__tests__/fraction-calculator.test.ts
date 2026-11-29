import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { calculateFraction as calc, decimalFraction, parseFraction, FractionError, type FractionOperation } from '../fraction-calculator';

describe('exact fraction arithmetic', () => {
  it.each([
    ['7/3', '0.125', 'add', '59/24', '2 11/24', '2.458(3)'],
    ['1/6', '1/3', 'add', '1/2', '1/2', '0.5'],
    ['0.1', '0.2', 'add', '3/10', '3/10', '0.3'],
    ['-7/3', '0', 'subtract', '-7/3', '-2 1/3', '-2.(3)'],
    ['2/3', '9/4', 'multiply', '3/2', '1 1/2', '1.5'],
    ['-2/3', '-4/9', 'divide', '3/2', '1 1/2', '1.5'],
    ['1', '1', 'subtract', '0', '0', '0'],
    ['1/7', '0', 'add', '1/7', '1/7', '0.(142857)'],
    ['1/90', '0', 'add', '1/90', '1/90', '0.0(1)'],
  ])('%s %s %s', (a, b, op, fraction, mixed, decimal) => {
    expect(calc(a, b, op as FractionOperation)).toMatchObject({ fraction, mixed, decimal: { text: decimal, truncated: false } });
  });
  it('normalizes signed denominators, zero and leading zeros, and accepts whitespace at slash', () => {
    expect(parseFraction(' \t+0006 \n/ -0008 ')).toEqual({ numerator: -3n, denominator: 4n });
    expect(parseFraction('-0/-50')).toEqual({ numerator: 0n, denominator: 1n });
    expect(parseFraction('-.125')).toEqual({ numerator: -1n, denominator: 8n });
    expect(parseFraction('+001.20')).toEqual({ numerator: 6n, denominator: 5n });
  });
  it('keeps integers beyond IEEE 754 and cancellations exact', () => {
    expect(calc('9007199254740993', '1', 'add').fraction).toBe('9007199254740994');
    const n = '9'.repeat(200);
    expect(calc(`${n}/7`, `7/${n}`, 'multiply').fraction).toBe('1');
    expect(calc(`-${n}`, n, 'add').fraction).toBe('0');
    expect(calc(n, n, 'multiply').fraction).toBe(String(BigInt(n) ** 2n));
  });
  it('distinguishes termination, repetition and truncation at the hundredth digit', () => {
    const terminating = decimalFraction({ numerator: 1n, denominator: 10n ** 100n });
    expect(terminating).toEqual({ text: '0.' + '0'.repeat(99) + '1', truncated: false });
    expect(decimalFraction({ numerator: 1n, denominator: 10n ** 101n })).toEqual({ text: '0.' + '0'.repeat(100) + '…', truncated: true });
    // Period exactly 100: remainder detection must precede the truncation check.
    expect(decimalFraction({ numerator: 1n, denominator: 10n ** 100n - 1n }).truncated).toBe(false);
    const long = calc('1/109', '0', 'add').decimal;
    expect(long.truncated).toBe(true); expect(long.text).toHaveLength(103);
    expect(calc('-1/109', '0', 'add').decimal.text).toMatch(/^-0\./);
  });
  it.each(['1e3', '1,5', '1 1/2', '1/2/3', '1.0/2', '1/', '/2', '1.', '−1', '١', 'NaN', 'Infinity', '--2', '1 + 2'])('rejects invalid syntax %s', input => {
    expect(() => parseFraction(input)).toThrowError('syntax');
  });
  it('rejects both zero denominator and dividing by a zero-valued fraction with field context', () => {
    for (const zero of ['0', '-0', '0.00', '0/99']) {
      try { calc('1', zero, 'divide'); throw Error('accepted'); }
      catch (error) { expect(error).toBeInstanceOf(FractionError); expect(error).toMatchObject({ code: 'divisionByZero', field: 'right' }); }
    }
    expect(() => parseFraction('1/-0')).toThrowError('zeroDenominator');
    expect(() => calc('1', '0/0', 'multiply')).toThrowError('zeroDenominator');
    expect(() => calc('1', '1', 'unknown' as FractionOperation)).toThrowError('operation');
  });
  it('enforces character and digit limits inclusively, counting leading zeros', () => {
    expect(parseFraction('1' + ' '.repeat(499)).numerator).toBe(1n);
    expect(() => parseFraction('1' + ' '.repeat(500))).toThrowError('inputLimit');
    expect(() => parseFraction(' '.repeat(10))).toThrowError('empty');
    expect(parseFraction('9'.repeat(200)).numerator).toBe(BigInt('9'.repeat(200)));
    expect(() => parseFraction('0'.repeat(201))).toThrowError('digitLimit');
    expect(() => parseFraction('1/' + '1'.repeat(201))).toThrowError('digitLimit');
    expect(parseFraction('.' + '0'.repeat(199) + '1').denominator).toBe(10n ** 200n);
    expect(() => parseFraction('0.' + '0'.repeat(199) + '1')).toThrowError('digitLimit');
  });
  it('agrees with independent floating point arithmetic for small random rational values', () => {
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 1, max: 1000 }), fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 1, max: 1000 }), (a, b, c, d) => {
      const x = a / b, y = c / d;
      for (const [op, expected] of [['add', x + y], ['subtract', x - y], ['multiply', x * y], ...(c ? [['divide', x / y]] : [])] as [FractionOperation, number][]) {
        const value = calc(`${a}/${b}`, `${c}/${d}`, op).value;
        expect(Number(value.numerator) / Number(value.denominator)).toBeCloseTo(expected, 9);
        expect(value.denominator).toBeGreaterThan(0n);
        if (!value.numerator) expect(value.denominator).toBe(1n);
        if (op === 'add') {
          const inverse = calc(`${value.numerator}/${value.denominator}`, `${a}/${b}`, 'subtract');
          expect(inverse.value).toEqual(parseFraction(`${c}/${d}`));
        }
      }
    }), { numRuns: 300 });
  });
});
