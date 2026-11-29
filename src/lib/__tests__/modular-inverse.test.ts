import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { calculateModularInverse as calc, ModularInverseError } from '../modular-inverse';

describe('modular multiplicative inverse', () => {
  it.each([
    ['17', '3120', '2753', '1'], ['3', '11', '4', '1'],
    ['-3', '11', '7', '1'], ['14', '11', '4', '1'],
    ['1', '2', '1', '1'], ['-1', '2', '1', '1'],
    ['6', '9', null, '3'], ['0', '7', null, '7'],
    ['12', '12', null, '12'], ['-12', '12', null, '12'],
  ])('a=%s mod %s', (a, m, inverse, gcd) => {
    const result = calc(a, m);
    expect(result).toMatchObject({ inverse, gcd });
    expect(BigInt(a) * BigInt(result.x) + BigInt(m) * BigInt(result.y)).toBe(BigInt(gcd));
    expect(result.verification === null).toBe(inverse === null);
    if (inverse !== null) expect(result.verification).toMatch(/= 1$/);
  });

  it('accepts surrounding whitespace, signs and leading zeros', () => {
    expect(calc(' \n-0003\t', '+0011')).toEqual(calc('-3', '11'));
    expect(calc('-0', '7')).toEqual(calc('0', '7'));
  });

  it('preserves integers beyond floating point precision and accepts maximum digit counts', () => {
    const a = '9007199254740993', m = '9007199254740994';
    expect(calc(a, m).inverse).toBe(a); // a = m - 1 is its own inverse.
    const large = '9'.repeat(200);
    expect(calc(String(BigInt(large) - 1n), large).inverse).toBe(String(BigInt(large) - 1n));
    expect(calc('-' + large, String(BigInt(large) - 1n)).inverse).toBe(String(BigInt(large) - 2n));
  });

  it('handles long Euclidean chains with 200-digit Fibonacci inputs', () => {
    let a = 1n, b = 1n;
    while (String(a + b).length <= 200) [a, b] = [b, a + b];
    const result = calc(String(a), String(b));
    expect(result.gcd).toBe('1');
    expect((a * BigInt(result.inverse!)) % b).toBe(1n);
    expect(a * BigInt(result.x) + b * BigInt(result.y)).toBe(1n);
  });

  it.each(['1.5', '1e3', '0x11', '3/2', '1 2', '1,000', '−3', '١٢', '１２', '+', '--3', 'NaN', 'Infinity', '1+2'])('rejects invalid input %s in either field', input => {
    expect(() => calc(input, '11')).toThrowError('syntax');
    expect(() => calc('3', input)).toThrowError('syntax');
  });

  it.each(['-11', '-1', '0', '1', '-0', '+0001'])('requires modulus >= 2: %s', modulus => {
    try { calc('3', modulus); throw Error('accepted'); }
    catch (error) { expect(error).toBeInstanceOf(ModularInverseError); expect(error).toMatchObject({ code: 'modulus', field: 'modulus' }); }
  });

  it('enforces limits inclusively before BigInt conversion, counting leading zeros', () => {
    expect(calc('3' + ' '.repeat(499), '11').inverse).toBe('4');
    for (const [bad, code] of [['3' + ' '.repeat(500), 'inputLimit'], ['0'.repeat(201), 'digitLimit'], ['', 'empty'], [' \n ', 'empty']]) {
      for (const field of ['value', 'modulus']) {
        try { calc(field === 'value' ? bad : '3', field === 'modulus' ? bad : '11'); throw Error('accepted'); }
        catch (error) { expect(error).toBeInstanceOf(ModularInverseError); expect(error).toMatchObject({ code, field }); }
      }
    }
  });

  it('agrees with an independent exhaustive search for small random inputs', () => {
    fc.assert(fc.property(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: 2, max: 250 }), (a, m) => {
      const normalized = ((a % m) + m) % m;
      const inverse = Array.from({ length: m }, (_, n) => n).find(n => (normalized * n) % m === 1);
      const gcd = Array.from({ length: m }, (_, n) => m - n).find(n => a % n === 0 && m % n === 0)!;
      const result = calc(String(a), String(m));
      expect(result.inverse).toBe(inverse === undefined ? null : String(inverse));
      expect(result.gcd).toBe(String(gcd));
      expect(result.normalized).toBe(String(normalized));
      expect(BigInt(a) * BigInt(result.x) + BigInt(m) * BigInt(result.y)).toBe(BigInt(gcd));
    }), { numRuns: 500 });
  });
});
