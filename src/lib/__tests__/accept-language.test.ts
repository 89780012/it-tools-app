import { describe, expect, it } from 'vitest';
import { AcceptLanguageError, analyzeAcceptLanguage } from '../accept-language';

describe('Accept-Language analysis', () => {
  it('parses header names, exact weights, wildcard rejection and stable ties', () => {
    const result = analyzeAcceptLanguage(' \tACCEPT-language:\t fr-CA;q=0.8, EN, de;q=0.800, *;Q=0 \t');
    expect(result).toEqual({ normalizedHeader: 'Accept-Language: en, fr-ca;q=0.8, de;q=0.8, *;q=0', preferences: [
      { range: 'en', quality: 1, position: 2, acceptable: true },
      { range: 'fr-ca', quality: 0.8, position: 1, acceptable: true },
      { range: 'de', quality: 0.8, position: 3, acceptable: true },
      { range: '*', quality: 0, position: 4, acceptable: false },
    ] });
  });
  it('preserves duplicate ranges and ignores empty list members', () => {
    expect(analyzeAcceptLanguage(',en, , EN;q=0,,').preferences).toEqual([
      { range: 'en', quality: 1, position: 1, acceptable: true },
      { range: 'en', quality: 0, position: 2, acceptable: false },
    ]);
  });
  it.each(['0', '0.', '0.000', '0.001', '0.999', '1', '1.', '1.0', '1.000'])('accepts RFC qvalue %s', value => {
    expect(analyzeAcceptLanguage(`en;q=${value}`).preferences[0].quality).toBe(Number(value));
  });
  it.each(['.5', '01', '+1', '-0', '1.001', '2', '0.0000', 'NaN', '1e0', '0,5', '', ' 0.5'])('rejects invalid qvalue %s', value => {
    expect(() => analyzeAcceptLanguage(`en;q=${value}`)).toThrow(AcceptLanguageError);
  });
  it.each(['en_US', 'en-*', '123', '-en', 'en-', 'en--US', 'abcdefghi', 'en-abcdefghi', '中文', 'en:'])('rejects invalid basic range %s', value => {
    expect(() => analyzeAcceptLanguage(value)).toThrow(expect.objectContaining({ code: 'range', item: 1 }));
  });
  it('accepts basic syntax without claiming registry validation', () => {
    expect(analyzeAcceptLanguage('ABCDEFGH-12345678, x-private, zh-Hant-TW').preferences.map(x => x.range)).toEqual(['abcdefgh-12345678', 'x-private', 'zh-hant-tw']);
  });
  it.each(['en;q=0.5;q=0.8', 'en;foo=bar', 'en;q =0.5', 'en;'])('rejects extra or malformed parameters %s', input => {
    expect(() => analyzeAcceptLanguage(input)).toThrow(expect.objectContaining({ code: 'weight', item: 1 }));
  });
  it.each(['', ' \t ', ', ,', 'Accept-Language:'])('rejects empty fields %s', input => {
    expect(() => analyzeAcceptLanguage(input)).toThrow(expect.objectContaining({ code: 'empty' }));
  });
  it.each(['en\r\nX: hi', 'en\nfr', 'en\0', 'en\x7f', 'en\x0b'])('rejects controls and header injection', input => {
    expect(() => analyzeAcceptLanguage(input)).toThrow(expect.objectContaining({ code: 'line' }));
  });
  it('reports nonempty entry position and enforces length/count before analysis', () => {
    expect(() => analyzeAcceptLanguage(',en,,fr;q=2')).toThrow(expect.objectContaining({ code: 'weight', item: 2 }));
    expect(analyzeAcceptLanguage(Array(100).fill('en').join(',')).preferences).toHaveLength(100);
    expect(() => analyzeAcceptLanguage(Array(101).fill('en').join(','))).toThrow(expect.objectContaining({ code: 'count' }));
    expect(analyzeAcceptLanguage('en'+' '.repeat(8190)).preferences).toHaveLength(1);
    expect(() => analyzeAcceptLanguage('en'+' '.repeat(8191))).toThrow(expect.objectContaining({ code: 'length' }));
  });
  it('retains every supported thousandth exactly and produces an idempotent normalized header', () => {
    for (let q = 0; q <= 1000; q++) {
      const result = analyzeAcceptLanguage(`fr;q=${(q / 1000).toFixed(3)},en;q=0.5`);
      expect(result.preferences.find(row => row.range === 'fr')?.quality).toBe(q / 1000);
      expect(analyzeAcceptLanguage(result.normalizedHeader).normalizedHeader).toBe(result.normalizedHeader);
    }
  });
});
