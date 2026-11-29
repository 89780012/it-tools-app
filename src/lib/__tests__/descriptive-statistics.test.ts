import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { descriptiveStatistics as calculate, StatisticsError, statisticNumber } from '../descriptive-statistics';

describe('descriptive statistics', () => {
  it('matches a known population dataset and R7 quartiles', () => {
    const result = calculate('2, 4, 4, 4, 5, 5, 7, 9');
    expect(result).toEqual({ count: 8, sum: 40, mean: 5, median: 4.5, min: 2, max: 9, range: 7,
      q1: 4, q3: 5.5, iqr: 1.5, populationVariance: 4, populationStdDev: 2,
      sampleVariance: 32 / 7, sampleStdDev: Math.sqrt(32 / 7), outliers: 1 });
  });
  it('handles singletons, all-equal values, negative values and strict outlier fences', () => {
    expect(calculate('-7')).toMatchObject({ count: 1, mean: -7, median: -7, q1: -7, q3: -7, range: 0,
      iqr: 0, populationVariance: 0, populationStdDev: 0, sampleVariance: null, sampleStdDev: null, outliers: 0 });
    expect(calculate('3 3 3')).toMatchObject({ sampleVariance: 0, outliers: 0 });
    expect(calculate('0 0 0 0 1')).toMatchObject({ q1: 0, q3: 0, outliers: 1 });
    expect(calculate('-6,0,0,4,4,4')).toMatchObject({ q1: 0, q3: 4, outliers: 0 }); // exactly on fence
    expect(calculate('-3 -1')).toMatchObject({ mean: -2, median: -2, q1: -2.5, q3: -1.5, sampleVariance: 2 });
  });
  it('accepts scientific notation, repeated separators and signed decimals; commas are separators', () => {
    expect(calculate(' ,;\t+2e1\r\n -.5; .50, 1. \u00a0').sum).toBe(21);
    expect(calculate('1,234')).toMatchObject({ count: 2, sum: 235 });
    expect(statisticNumber(-0)).toBe('0');
    expect(statisticNumber(1 / 3)).toBe('0.333333333333');
    expect(statisticNumber(1e100)).toBe('1e+100');
  });
  it('retains variance around a large common offset and compensates cancellation', () => {
    expect(calculate('10000000000000000 10000000000000002')).toMatchObject({ populationVariance: 1, sampleVariance: 2 });
    expect(calculate('1e100 1 -1e100')).toMatchObject({ sum: 1, mean: 1 / 3 });
    expect(calculate('1e-100 -1e-100').populationVariance).toBe(1e-200);
  });
  it('matches independent exact-integer moments across generated datasets', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -10000, max: 10000 }), { minLength: 1, maxLength: 100 }), values => {
      const result = calculate(values.join('\n')), n = values.length;
      const total = values.reduce((s, v) => s + v, 0), squares = values.reduce((s, v) => s + v * v, 0);
      const variance = (n * squares - total * total) / (n * n);
      expect(result.mean).toBe(total / n);
      expect(result.populationVariance! / Math.max(1, variance)).toBeCloseTo(variance / Math.max(1, variance), 12);
      const reverse = calculate([...values].reverse().join(','));
      expect(reverse.median).toBe(result.median);
      expect(reverse.q1).toBe(result.q1); expect(reverse.q3).toBe(result.q3);
      expect(reverse.outliers).toBe(result.outliers);
    }), { numRuns: 300 });
  });
  it.each(['NaN', 'Infinity', '0x10', '1_000', '1/2', '1e', '−2', '١٢', '2px', '1.2.3'])('rejects invalid number %s with its position', token => {
    try { calculate(`1; ${token}; 3`); throw new Error('accepted'); }
    catch (error) { expect(error).toBeInstanceOf(StatisticsError); expect(error).toMatchObject({ code: 'syntax', index: 2 }); }
  });
  it.each(['1e101', '-1e101', '1e-101', '-1e-101', '1e-999', '1e999'])('rejects magnitude or underflow %s', token => {
    expect(() => calculate(token)).toThrowError('range');
  });
  it('enforces inclusive size, count and magnitude limits before work', () => {
    expect(() => calculate(' ; ,\n')).toThrowError('empty');
    expect(calculate('0' + ' '.repeat(199999)).count).toBe(1);
    expect(() => calculate('0' + ' '.repeat(200000))).toThrowError('inputLimit');
    const bounded = calculate(Array(10000).fill('1e100').join(','));
    expect(bounded.count).toBe(10000);
    for (const value of Object.values(bounded)) expect(Number.isFinite(value)).toBe(true);
    expect(() => calculate(Array(10001).fill('0').join(','))).toThrowError('countLimit');
    expect(calculate('-1e100,1e-100,0').count).toBe(3);
  });
});
