import { describe, expect, it } from 'vitest';
import { checkEtag, EtagError, parseEtagList } from '../etag-checker';
const check = (current = '"v1"', header = '"v1"', condition: 'if-match' | 'if-none-match' = 'if-none-match', method: 'GET' | 'HEAD' | 'OTHER' = 'GET', exists = true) => checkEtag(current, header, condition, method, exists);
function error(action: () => unknown, code: string) {
  try { action(); throw new Error('Expected rejection'); } catch (caught) { expect(caught).toBeInstanceOf(EtagError); expect((caught as EtagError).code).toBe(code); }
}
describe('ETag conditions (RFC 9110)', () => {
  it.each([
    ['"v1"', '"v1"', true, true], ['"v1"', 'W/"v1"', false, true],
    ['W/"v1"', '"v1"', false, true], ['W/"v1"', 'W/"v1"', false, true],
    ['"v1"', '"V1"', false, false], ['""', '""', true, true],
  ])('strong/weak truth table %s %s', (current, header, strong, weak) => {
    expect(check(current, header, 'if-match')).toMatchObject({ matched: strong, satisfied: strong, outcome: strong ? 'proceed' : 'preconditionFailed', status: strong ? null : 412 });
    for (const method of ['GET', 'HEAD', 'OTHER'] as const) {
      expect(check(current, header, 'if-none-match', method)).toMatchObject({ matched: weak, satisfied: !weak, status: weak ? method === 'OTHER' ? 412 : 304 : null });
    }
  });
  it('keeps commas and literal backslashes inside opaque tags', () => {
    expect(check('"a,b\\c"', ' "no" , W/"a,b\\c"\t').matches).toEqual(['W/"a,b\\c"']);
    expect(parseEtagList('"*", "W/", "a,b"')).toHaveLength(3);
  });
  it.each([true, false])('wildcard depends only on resource existence: %s', exists => {
    expect(check('W/"v1"', ' \t*\t ', 'if-match', 'GET', exists)).toMatchObject({ matched: exists, satisfied: exists, status: exists ? null : 412 });
    expect(check('"v1"', '*', 'if-none-match', 'GET', exists)).toMatchObject({ matched: exists, satisfied: !exists, status: exists ? 304 : null });
  });
  it('a missing resource never matches a list and ignores the disabled ETag field', () => {
    expect(check('bad value', '"v1"', 'if-match', 'OTHER', false)).toMatchObject({ current: null, matched: false, status: 412 });
    expect(check('', '"v1"', 'if-none-match', 'GET', false).status).toBeNull();
  });
  it('accepts etagc punctuation and obs-text; rejects characters outside the byte grammar', () => {
    expect(check('"!#~\x80\xff"', '"!#~\x80\xff"').matched).toBe(true);
    for (const character of [' ', '\t', '\n', '\r', '\x00', '\x7f', '\u0100', '🌍']) error(() => check(`"a${character}b"`), 'current');
  });
  it.each(['', 'v1', 'w/"v1"', 'W/ "v1"', '* , "v1"', '"v1",', ',"v1"', '"v1",,"v2"', '"v1"\n', '"a\\"b"', 'ETag: "v1"', '"unclosed'])('rejects invalid header %j', value => error(() => check('"v1"', value), 'header'));
  it('requires exactly one current tag; does not trim HTTP-invalid newlines', () => {
    for (const value of ['', '*', '"a","b"', '"v1"\n', '\n"v1"']) error(() => check(value), 'current');
    expect(check('\t "v1" \t').matched).toBe(true);
  });
  it('enforces exact per-tag, per-field and list limits', () => {
    expect(parseEtagList('"' + 'a'.repeat(510) + '"')).toHaveLength(1);
    error(() => parseEtagList('"' + 'a'.repeat(511) + '"'), 'header');
    error(() => check('"' + 'a'.repeat(511) + '"'), 'current');
    expect(parseEtagList(' '.repeat(8189) + '"" ')).toHaveLength(1);
    error(() => parseEtagList(' '.repeat(8190) + '"" '), 'limit');
    error(() => check(' '.repeat(8193), '*', 'if-match', 'GET', false), 'limit');
    expect(parseEtagList(Array(100).fill('""').join(','))).toHaveLength(100);
    error(() => parseEtagList(Array(101).fill('""').join(',')), 'count');
  });
  it('preserves all matches in order and never normalizes tag contents', () => {
    expect(check('"Ab"', '"ab", W/"Ab", "Ab", W/"Ab"').matches).toEqual(['W/"Ab"', '"Ab"', 'W/"Ab"']);
    expect(check('"%41"', '"A"').matched).toBe(false);
  });
});
