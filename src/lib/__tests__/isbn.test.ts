import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { validateIsbn as parse, IsbnError, ISBN_MAX_INPUT, type IsbnErrorCode } from '../isbn';
function fails(input: string, code: IsbnErrorCode, expected = '') {
  expect(() => parse(input)).toThrow(IsbnError);
  try { parse(input); } catch (error) { expect(error).toMatchObject({ code, expected }); }
}
describe('ISBN validation and conversion', () => {
  it.each([
    ['0-306-40615-2', '0306406152', '9780306406157'],
    ['0-8044-2957-x', '080442957X', '9780804429573'],
    ['1 56619 909 3', '1566199093', '9781566199094'],
    ['0000000000', '0000000000', '9780000000002'],
  ])('validates %s and round trips without losing leading zeroes', (input, isbn10, isbn13) => {
    expect(parse(input)).toEqual({ format: 'ISBN-10', normalized: isbn10, checkDigit: isbn10.at(-1), isbn10, isbn13 });
    expect(parse(isbn13)).toEqual({ format: 'ISBN-13', normalized: isbn13, checkDigit: isbn13.at(-1), isbn10, isbn13 });
  });
  it('accepts 979 without fabricating an ISBN-10', () => {
    expect(parse('979-10-90636-07-1')).toEqual({ format: 'ISBN-13', normalized: '9791090636071', checkDigit: '1', isbn10: null, isbn13: '9791090636071' });
  });
  it('accepts the exact input bound but not one extra character', () => {
    expect(parse('0306406152'.padEnd(ISBN_MAX_INPUT, ' ')).isbn10).toBe('0306406152');
    fails('0306406152'.padEnd(ISBN_MAX_INPUT + 1, ' '), 'inputLimit');
  });
  it.each(['', '   '])('rejects blank input %j', input => fails(input, 'empty'));
  it.each(['123', '978030640615', '030640615', '--------------', '12345678901234'])('rejects wrong length %j', input => fails(input, 'length'));
  it.each(['ISBN 0306406152', '0306406152\n', '0306406152\t', '０３０６４０６１５２', '030640615😀', '03X6406152', '978030640615X', '<script>'])('rejects invalid characters %j', input => fails(input, 'characters'));
  it.each(['9770306406158', '1234567890128'])('rejects non-ISBN EAN prefix %j', input => fails(input, 'prefix'));
  it.each([
    ['0306406153', '2'], ['0804429570', 'X'], ['9780306406158', '7'], ['9791090636070', '1'], ['0000000001', '0'],
  ])('reports the expected check digit for %s', (input, expected) => fails(input, 'checksum', expected));
  it('preserves the arithmetic invariants for generated ISBN-10 and both ISBN-13 prefixes', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 9, maxLength: 9 }), digits => {
      const body = digits.join('');
      // Use the equivalent ascending-weight ISBN-10 equation as an independent oracle.
      const check = digits.reduce((sum, digit, index) => sum + digit * (index + 1), 0) % 11;
      const isbn10 = body + (check === 10 ? 'X' : check);
      const converted = parse(isbn10);
      expect(parse(converted.isbn13).isbn10).toBe(isbn10);
      for (const prefix of ['978', '979']) {
        const data = prefix + body;
        const sum = [...data].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
        const isbn13 = data + ((10 - sum % 10) % 10);
        expect(parse(isbn13).isbn13).toBe(isbn13);
        expect(parse(isbn13).isbn10).toBe(prefix === '978' ? isbn10 : null);
        for (let replacement = 0; replacement < 10; replacement++) {
          if (String(replacement) !== isbn13.at(-1)) fails(data + replacement, 'checksum', isbn13.at(-1));
        }
      }
    }), { numRuns: 200 });
  });
});
