export type RomanMode = 'encode' | 'decode';
export type RomanErrorCode = 'empty' | 'inputLimit' | 'decimalSyntax' | 'range' | 'romanSyntax' | 'nonCanonical';
export class RomanError extends Error {
  constructor(public code: RomanErrorCode) { super(code); this.name = 'RomanError'; }
}
export const ROMAN_MAX_INPUT = 100;
const places = [
  ['thousands', 1000, ['', 'M', 'MM', 'MMM']],
  ['hundreds', 100, ['', 'C', 'CC', 'CCC', 'CD', 'D', 'DC', 'DCC', 'DCCC', 'CM']],
  ['tens', 10, ['', 'X', 'XX', 'XXX', 'XL', 'L', 'LX', 'LXX', 'LXXX', 'XC']],
  ['ones', 1, ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']],
] as const;
export interface RomanResult {
  decimal: number;
  roman: string;
  parts: { place: typeof places[number][0]; roman: string; value: number }[];
}
const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

/** Standard subtractive notation, deliberately restricted to integers 1–3999. */
export function convertRoman(input: string, mode: RomanMode): RomanResult {
  if (input.length > ROMAN_MAX_INPUT) throw new RomanError('inputLimit');
  const text = input.trim();
  if (!text) throw new RomanError('empty');
  let decimal: number;
  if (mode === 'encode') {
    if (!/^[0-9]+$/.test(text)) throw new RomanError('decimalSyntax');
    decimal = Number(text);
    if (decimal < 1 || decimal > 3999) throw new RomanError('range');
  } else {
    // Reject Unicode numerals and multi-character case expansions before folding.
    if (!/^[IVXLCDMivxlcdm]+$/.test(text)) throw new RomanError('romanSyntax');
    const roman = text.toUpperCase();
    if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(roman)) {
      throw new RomanError('nonCanonical');
    }
    decimal = [...roman].reduce((sum, char, index) => sum + (values[char] < (values[roman[index + 1]] ?? 0) ? -values[char] : values[char]), 0);
  }
  const parts = places.flatMap(([place, power, symbols]) => {
    const digit = Math.floor(decimal / power) % 10;
    return digit ? [{ place, roman: symbols[digit], value: digit * power }] : [];
  });
  return { decimal, roman: parts.map(part => part.roman).join(''), parts };
}
