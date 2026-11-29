import { describe, it, expect } from 'vitest';
import { CrtError, solveChineseRemainder as solve } from '../chinese-remainder';

describe('generalized Chinese remainder solver', () => {
  it('solves the classic coprime system and verifies each result', () => {
    const result = solve('2, 3\n3, 5\n2, 7');
    expect(result).toMatchObject({ solution: '23', period: '105', conflict: null });
    expect(result.checks.map(row => row.remainder)).toEqual(['2', '3', '2']);
  });
  it('handles noncoprime moduli, redundant constraints, duplicates and negative residues', () => {
    expect(solve('2, 6\n8, 9')).toMatchObject({ solution: '8', period: '18' });
    expect(solve('-1, 4\n3, 8\n11, 8')).toMatchObject({ solution: '3', period: '8' });
    expect(solve('0, 2\n0, 4')).toMatchObject({ solution: '0', period: '4' });
    expect(solve('7, 2')).toMatchObject({ solution: '1', period: '2' });
  });
  it('reports the physical line and mathematical reason for a conflict', () => {
    expect(solve('\n0, 4\n\n3, 6')).toMatchObject({ solution: null, period: null, checks: [], conflict: { line: 4, gcd: '2', difference: '3', remainder: '1' } });
    expect(solve('3, 8\n0, 4').conflict).toEqual({ line: 2, gcd: '4', difference: '-3', remainder: '1' });
  });
  it('accepts signed decimal integers, leading zeroes, mixed separators and line endings', () => {
    expect(solve(' \t+002 , +003\r\n\r3\t5\n2 7\n ')).toMatchObject({ solution: '23', period: '105' });
  });
  it('preserves precision at 100 digits and computes a period beyond input precision', () => {
    const m = 10n ** 99n, n = m - 1n;
    const result = solve(`-1, ${m}\n-1, ${n}`);
    expect(result.period).toBe(String(m * n));
    expect(result.solution).toBe(String(m * n - 1n));
    expect(result.rows[0].residue).toBe(String(m - 1n));
    expect(result.checks.map(row => row.remainder)).toEqual([String(m - 1n), String(n - 1n)]);
  });
  it('matches independent brute force for every residue pair with moduli 2–9', () => {
    for (let m = 2; m <= 9; m++) for (let n = 2; n <= 9; n++) {
      let lcm = m;
      while (lcm % n) lcm += m;
      for (let a = 0; a < m; a++) for (let b = 0; b < n; b++) {
        const expected = Array.from({ length: lcm }, (_, x) => x).find(x => x % m === a && x % n === b);
        const result = solve(`${a},${m}\n${b},${n}`);
        expect(result.solution).toBe(expected === undefined ? null : String(expected));
        expect(result.period).toBe(expected === undefined ? null : String(lcm));
      }
    }
  });
  it('is invariant under equation order and adding multiples to residues', () => {
    const inputs = ['2,6\n8,9\n8,15', '8,15\n2,6\n8,9', '-4,6\n17,9\n-7,15'];
    for (const input of inputs) expect(solve(input)).toMatchObject({ solution: '8', period: '90' });
  });
  it('accepts 20 equations and exactly 8192 code units', () => {
    expect(solve(Array(20).fill('1,2').join('\n')).solution).toBe('1');
    expect(solve(' '.repeat(8189) + '1,2').solution).toBe('1');
  });
  it.each([
    ['', 'empty', 0], [' \n\t', 'empty', 0], ['x'.repeat(8193), 'inputLimit', 0],
    [Array(21).fill('1,2').join('\n'), 'rowLimit', 0],
    ['1,2\n\n1.5,3', 'syntax', 3], ['1e2,3', 'syntax', 1], ['0x10,3', 'syntax', 1],
    ['１,3', 'syntax', 1], ['1,2,3', 'syntax', 1], ['1;3', 'syntax', 1], ['x ≡ 2 mod 3', 'syntax', 1],
    ['1,2 # comment', 'syntax', 1], ['1,,2', 'syntax', 1], ['1,', 'syntax', 1], ['1\v2', 'syntax', 1],
    ['1\u00002', 'syntax', 1], ['1,2\u20283,5', 'syntax', 1], ['1 2 3', 'syntax', 1],
    [`${'0'.repeat(101)},2`, 'digitLimit', 1], [`1,${'2'.repeat(101)}`, 'digitLimit', 1],
    ['1,0', 'modulus', 1], ['1,-2', 'modulus', 1], ['1,1', 'modulus', 1],
    ['0,2\n1,2\nbad', 'syntax', 3],
  ])('rejects invalid input %#', (input, code, line) => {
    try { solve(input); expect.fail('Expected a typed error'); }
    catch (error) { expect(error).toBeInstanceOf(CrtError); expect(error).toMatchObject({ code, line }); }
  });
});
