export const ISBN_MAX_INPUT = 100;
export const ISBN_EXAMPLE = '0-8044-2957-X';
export type IsbnErrorCode = 'empty' | 'inputLimit' | 'characters' | 'length' | 'prefix' | 'checksum';
export class IsbnError extends Error {
  constructor(public code: IsbnErrorCode, public expected = '') { super(code); }
}
export interface IsbnResult {
  format: 'ISBN-10' | 'ISBN-13';
  normalized: string;
  checkDigit: string;
  isbn10: string | null;
  isbn13: string;
}
function digit10(body: string) {
  const sum = [...body].reduce((sum, digit, index) => sum + Number(digit) * (10 - index), 0);
  const digit = (11 - sum % 11) % 11;
  return digit === 10 ? 'X' : String(digit);
}
function digit13(body: string) {
  const sum = [...body].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0);
  return String((10 - sum % 10) % 10);
}
/** Check syntax and checksum only; no allocation registry or book lookup. */
export function validateIsbn(input: string): IsbnResult {
  if (input.length > ISBN_MAX_INPUT) throw new IsbnError('inputLimit');
  if (!input.trim()) throw new IsbnError('empty');
  // Only ASCII spaces and hyphens are separators. Preserve leading zeroes.
  if (!/^[0-9Xx -]+$/.test(input)) throw new IsbnError('characters');
  const normalized = input.replace(/[ -]/g, '').toUpperCase();
  if (![10, 13].includes(normalized.length)) throw new IsbnError('length');
  const is10 = normalized.length === 10;
  if (!(is10 ? /^\d{9}[\dX]$/ : /^\d{13}$/).test(normalized)) throw new IsbnError('characters');
  if (!is10 && !/^(978|979)/.test(normalized)) throw new IsbnError('prefix');
  const body = normalized.slice(0, -1);
  const expected = is10 ? digit10(body) : digit13(body);
  if (normalized.at(-1) !== expected) throw new IsbnError('checksum', expected);
  const body13 = is10 ? `978${body}` : body;
  const isbn13 = body13 + digit13(body13);
  const body10 = isbn13.slice(3, -1);
  return {
    format: is10 ? 'ISBN-10' : 'ISBN-13',
    normalized,
    checkDigit: expected,
    isbn10: isbn13.startsWith('978') ? body10 + digit10(body10) : null,
    isbn13,
  };
}
