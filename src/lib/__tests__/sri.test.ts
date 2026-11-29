// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateSri, parseSriMetadata, sriTextBytes, SriError, SRI_ALGORITHMS, SRI_MAX_BYTES, SRI_MAX_TEXT } from '../sri';

const abc = [
  'sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=',
  'sha384-ywB1P0WjXou1oD1pmsZQBycsMqsO3tFjGotgWkP/W+2AhgcroefMI1i67KE0yCWn',
  'sha512-3a81oZNherrMQXNJriBBMRLm+k6JqX6iCp7u5ktV05ohkpkqJ0/BqDa6PCOj/uu9RU1EI2Q86A4qmslPpUyknw==',
];
const token = (algorithm: string, value: string | Uint8Array) => `${algorithm}-${createHash(algorithm).update(value).digest('base64')}`;
afterEach(() => vi.unstubAllGlobals());

describe('SRI generation and strongest-algorithm verification', () => {
  it('matches published SHA-2 abc test vectors', async () => {
    const result = await generateSri(sriTextBytes('abc'));
    expect(result.tokens.map(t => t.integrity)).toEqual(abc);
    expect(result.bytes).toBe(3);
    expect(result.verification).toBeUndefined();
  });
  it.each(['', 'hello\n', '你好 🌍', 'a\r\nb', ' a ', '\uFEFFabc', '\uD800'])('hashes UTF-8 exactly for %j', async text => {
    const result = await generateSri(sriTextBytes(text));
    expect(result.bytes).toBe(Buffer.byteLength(text));
    expect(result.tokens.map(t => t.integrity)).toEqual(SRI_ALGORITHMS.map(a => token(a, text)));
  });
  it('preserves binary zeroes and non-UTF-8 bytes', async () => {
    const bytes = Uint8Array.from([0, 255, 254, 128, 13, 10, 0]);
    const result = await generateSri(bytes);
    expect(result.tokens.map(t => t.integrity)).toEqual(SRI_ALGORITHMS.map(a => token(a, bytes)));
  });
  it('accepts exactly the byte limit and rejects one byte more', async () => {
    expect((await generateSri(new Uint8Array(SRI_MAX_BYTES))).bytes).toBe(SRI_MAX_BYTES);
    await expect(generateSri(new Uint8Array(SRI_MAX_BYTES + 1))).rejects.toMatchObject({ code: 'size' });
  });
  it('limits UTF-16 units before encoding and preserves multibyte input at the limit', () => {
    expect(sriTextBytes('好'.repeat(SRI_MAX_TEXT)).length).toBe(SRI_MAX_TEXT * 3);
    expect(() => sriTextBytes('a'.repeat(SRI_MAX_TEXT + 1))).toThrowError(new SriError('textLimit'));
  });
  it('accepts ASCII whitespace and duplicate tokens', () => {
    expect(parseSriMetadata(` \r\n${abc[0]}\t${abc[0]}\f`)).toHaveLength(2);
    expect(parseSriMetadata(' \r\n\t\f')).toEqual([]);
    expect(parseSriMetadata(Array(100).fill(abc[0]).join(' '))).toHaveLength(100);
  });
  it('enforces metadata count and length independently', () => {
    expect(() => parseSriMetadata(Array(101).fill(abc[0]).join(' '))).toThrowError(new SriError('metadataLimit'));
    expect(parseSriMetadata(' '.repeat(8192))).toEqual([]);
    expect(() => parseSriMetadata(' '.repeat(8193))).toThrowError(new SriError('metadataLimit'));
  });
  it.each([
    'sha1-AAAA', 'SHA256-' + abc[0].split('-')[1], abc[0].replace(/=$/, ''),
    abc[0].replace('+', '-'), abc[0] + '?foo', `integrity="${abc[0]}"`,
    abc[0].replace('Fa0=', 'Fa1='), 'sha256-AAAA', 'sha384-' + abc[0].split('-')[1],
    abc[0] + '\u00a0', abc[0] + '==', 'sha256-%%%%', 'sha256-AAA=A',
  ])('rejects unsupported or noncanonical metadata %s', value => {
    expect(() => parseSriMetadata(value)).toThrowError(new SriError('metadataFormat'));
  });
  it.each(SRI_ALGORITHMS)('matches each supported algorithm %s', async algorithm => {
    const result = await generateSri(sriTextBytes('abc'), token(algorithm, 'abc'));
    expect(result.verification).toEqual({ algorithm, matches: true });
  });
  it('a weaker match cannot hide a stronger mismatch', async () => {
    const result = await generateSri(sriTextBytes('abc'), `${token('sha512', 'wrong')} ${abc[0]}`);
    expect(result.verification).toEqual({ algorithm: 'sha512', matches: false });
  });
  it('accepts any matching digest at the strongest level regardless of order', async () => {
    for (const metadata of [
      `${token('sha384', 'wrong')} ${abc[1]} ${token('sha256', 'wrong')}`,
      `${abc[1]} ${token('sha384', 'wrong')}`,
    ]) expect((await generateSri(sriTextBytes('abc'), metadata)).verification).toEqual({ algorithm: 'sha384', matches: true });
  });
  it('rejects malformed metadata rather than ignoring it beside valid tokens', async () => {
    await expect(generateSri(sriTextBytes('abc'), `${abc[0]} garbage`)).rejects.toMatchObject({ code: 'metadataFormat' });
  });
  it('handles missing Web Crypto and digest failures explicitly', async () => {
    vi.stubGlobal('crypto', {});
    await expect(generateSri(sriTextBytes('abc'))).rejects.toMatchObject({ code: 'unavailable' });
    vi.stubGlobal('crypto', { subtle: { digest: () => Promise.reject(new Error('failed')) } });
    await expect(generateSri(sriTextBytes('abc'))).rejects.toMatchObject({ code: 'unavailable' });
  });
});
