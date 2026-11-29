import { describe, expect, it } from 'vitest';
import { convertRoman as convert, RomanError, ROMAN_MAX_INPUT, type RomanErrorCode, type RomanMode } from '../roman-numerals';

function fails(text: string, mode: RomanMode, code: RomanErrorCode) {
  expect(() => convert(text, mode)).toThrow(RomanError);
  try { convert(text, mode); } catch (error) { expect(error).toMatchObject({ code }); }
}
describe('standard Roman numerals', () => {
  it.each([
    [1, 'I'], [3, 'III'], [4, 'IV'], [8, 'VIII'], [9, 'IX'], [40, 'XL'], [49, 'XLIX'],
    [90, 'XC'], [99, 'XCIX'], [400, 'CD'], [444, 'CDXLIV'], [900, 'CM'], [944, 'CMXLIV'],
    [1000, 'M'], [1066, 'MLXVI'], [1984, 'MCMLXXXIV'], [2026, 'MMXXVI'], [3888, 'MMMDCCCLXXXVIII'], [3999, 'MMMCMXCIX'],
  ])('matches independent vector %s = %s in both directions', (number, roman) => {
    expect(convert(String(number), 'encode')).toMatchObject({ decimal: number, roman });
    expect(convert(roman, 'decode')).toMatchObject({ decimal: number, roman });
  });
  it('normalizes lowercase, outer whitespace and decimal leading zeros', () => {
    expect(convert(' \nmcmlxXXiv\t', 'decode')).toEqual(convert('0001984', 'encode'));
    expect(convert(' 0001\t', 'encode').roman).toBe('I');
  });
  it('decomposes by nonzero place values rather than individual symbols', () => {
    expect(convert('1984', 'encode').parts).toEqual([
      { place: 'thousands', roman: 'M', value: 1000 }, { place: 'hundreds', roman: 'CM', value: 900 },
      { place: 'tens', roman: 'LXXX', value: 80 }, { place: 'ones', roman: 'IV', value: 4 },
    ]);
    expect(convert('1010', 'encode').parts).toEqual([
      { place: 'thousands', roman: 'M', value: 1000 }, { place: 'tens', roman: 'X', value: 10 },
    ]);
  });
  it('checks all 3999 numbers against an independent greedy encoder, with unique forms and exact inverse', () => {
    const tokens: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    const seen = new Set<string>();
    for (let number = 1; number <= 3999; number++) {
      let rest = number, expected = '';
      for (const [value, symbol] of tokens) while (rest >= value) { expected += symbol; rest -= value; }
      const result = convert(String(number), 'encode');
      expect(result.roman).toBe(expected); expect(seen.has(expected)).toBe(false); seen.add(expected);
      expect(convert(expected.toLowerCase(), 'decode')).toEqual(result);
      expect(result.parts.reduce((sum, part) => sum + part.value, 0)).toBe(number);
    }
    expect(seen.size).toBe(3999);
  });
  it.each(['', ' \t\n '])('rejects empty input %j in either mode', text => {
    fails(text, 'encode', 'empty'); fails(text, 'decode', 'empty');
  });
  it.each(['-1', '+1', '1.0', '1e3', '1,000', '1 000', '１２', '١٢', '१२', 'X', '1\n2', '1\0'])('rejects decimal syntax %j', text => fails(text, 'encode', 'decimalSyntax'));
  it.each(['0', '0000', '4000', '99999999999999999999999999999'])('rejects decimal range %j', text => fails(text, 'encode', 'range'));
  it.each(['Ⅳ', 'ⅳ', 'Ⅰ', 'Ｍ', 'ı', 'ſ', 'M C', 'X\nI', '123', 'N', 'I\u0305V', '😀', '<IV>', 'IV\0'])('rejects non-ASCII or unsupported Roman input %j', text => fails(text, 'decode', 'romanSyntax'));
  it.each(['IIII', 'VV', 'XXXX', 'LL', 'CCCC', 'DD', 'MMMM', 'IC', 'IL', 'IM', 'ID', 'VX', 'XD', 'XM', 'LC', 'DM', 'IIV', 'IIX', 'IXIX', 'IVIV', 'VIV', 'XLX', 'XCX', 'CDC', 'CMC', 'MCMC', 'I'.repeat(100)])('rejects noncanonical Roman input %s', text => fails(text, 'decode', 'nonCanonical'));
  it('enforces the input limit before trimming or parsing', () => {
    expect(convert('1'.padStart(ROMAN_MAX_INPUT, '0'), 'encode').decimal).toBe(1);
    expect(convert('I'.padEnd(ROMAN_MAX_INPUT, ' '), 'decode').decimal).toBe(1);
    fails('1'.padStart(ROMAN_MAX_INPUT + 1, '0'), 'encode', 'inputLimit');
    fails('I'.padEnd(ROMAN_MAX_INPUT + 1, ' '), 'decode', 'inputLimit');
    fails(' '.repeat(ROMAN_MAX_INPUT + 1), 'decode', 'inputLimit');
  });
});
