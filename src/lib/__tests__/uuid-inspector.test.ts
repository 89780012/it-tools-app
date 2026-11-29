import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { inspectUuid, UuidError, UUID_EXAMPLE } from '../uuid-inspector';

const v1 = 'c232ab00-9414-11ec-b3c8-9f6bdeced846';
const v7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
function error(value: string, code: string) {
  expect(() => inspectUuid(value)).toThrow(UuidError);
  try { inspectUuid(value); } catch (e) { expect((e as UuidError).code).toBe(code); }
}
function fromTicks(ticks: bigint, version: 1 | 6) {
  const h = ticks.toString(16).padStart(15, '0');
  return version === 1
    ? `${h.slice(7)}-${h.slice(3, 7)}-1${h.slice(0, 3)}-b3c8-9f6bdeced846`
    : `${h.slice(0, 8)}-${h.slice(8, 12)}-6${h.slice(12)}-b3c8-9f6bdeced846`;
}
describe('UUID structure and RFC 9562 fields', () => {
  it.each([v1, v1.toUpperCase(), ` \n${v1}\t`, v1.replaceAll('-', ''), `{${v1}}`, `URN:UUID:${v1.toUpperCase()}`])('normalizes supported spelling %s', value => {
    expect(inspectUuid(value)).toMatchObject({ canonical: v1, compact: v1.replaceAll('-', ''), urn: `urn:uuid:${v1}`, variant: 'rfc', version: 1, kind: 'standard' });
  });
  it('decodes RFC v1 and v6 examples to the same exact timestamp and fields', () => {
    for (const uuid of [v1, UUID_EXAMPLE]) expect(inspectUuid(uuid)).toMatchObject({
      timestamp: { iso: '2022-02-22T19:22:22.0000000Z', unixMilliseconds: '1645557742000', ticks: '138648505420000000' },
      clockSequence: 13256, node: '9f:6b:de:ce:d8:46',
    });
  });
  it('decodes the RFC v7 example without treating random bits as a timestamp', () => {
    expect(inspectUuid(v7).timestamp).toEqual({ iso: '2022-02-22T19:22:22.000Z', unixMilliseconds: '1645557742000' });
    expect(inspectUuid(v7).node).toBeUndefined();
    expect(inspectUuid(v7.replace('7cc3', '7000').replace('98c4', 'bfff')).timestamp).toEqual(inspectUuid(v7).timestamp);
  });
  it.each([1, 6] as const)('keeps the v%s Gregorian epoch, pre-Unix floor and 100 ns precision', version => {
    expect(inspectUuid(fromTicks(0n, version)).timestamp).toEqual({ iso: '1582-10-15T00:00:00.0000000Z', unixMilliseconds: '-12219292800000', ticks: '0' });
    expect(inspectUuid(fromTicks(122192927999999999n, version)).timestamp).toEqual({ iso: '1969-12-31T23:59:59.9999999Z', unixMilliseconds: '-1', ticks: '122192927999999999' });
    expect(inspectUuid(fromTicks(122192928000000001n, version)).timestamp).toMatchObject({ iso: '1970-01-01T00:00:00.0000001Z', unixMilliseconds: '0' });
    expect(inspectUuid(fromTicks((1n << 60n) - 1n, version)).timestamp?.ticks).toBe('1152921504606846975');
  });
  it('matches v1 and v6 throughout the full 60-bit timestamp range', () => {
    fc.assert(fc.property(fc.bigInt({ min: 0n, max: (1n << 60n) - 1n }), ticks => {
      const first = inspectUuid(fromTicks(ticks, 1)), sixth = inspectUuid(fromTicks(ticks, 6));
      expect(first.timestamp).toEqual(sixth.timestamp);
      expect(first.timestamp!.ticks).toBe(ticks.toString());
      expect(BigInt(first.timestamp!.unixMilliseconds)).toBe(ticks / 10000n - 12219292800000n);
      expect(first.timestamp!.iso.slice(-8, -1)).toBe((ticks % 10000000n).toString().padStart(7, '0'));
    }), { numRuns: 250 });
  });
  it('supports both v7 timestamp endpoints including expanded ISO years', () => {
    expect(inspectUuid('00000000-0000-7000-8000-000000000000').timestamp).toEqual({ iso: '1970-01-01T00:00:00.000Z', unixMilliseconds: '0' });
    expect(inspectUuid('ffffffff-ffff-7fff-bfff-ffffffffffff').timestamp).toEqual({ iso: '+010889-08-02T05:31:50.655Z', unixMilliseconds: '281474976710655' });
  });
  it.each([['0', 'ncs'], ['7', 'ncs'], ['8', 'rfc'], ['9', 'rfc'], ['a', 'rfc'], ['b', 'rfc'], ['c', 'microsoft'], ['d', 'microsoft'], ['e', 'reserved'], ['f', 'reserved']])('classifies variant nibble %s', (nibble, variant) => {
    const info = inspectUuid(`017f22e2-79b0-7cc3-${nibble}8c4-dc0c0c07398f`);
    expect(info.variant).toBe(variant);
    expect(!!info.timestamp).toBe(variant === 'rfc');
  });
  it.each(['00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff'])('recognizes special UUID %s before interpreting fields', value => {
    const r = inspectUuid(value);
    expect(r.kind).toBe(value[0] === '0' ? 'nil' : 'max');
    expect(r.timestamp).toBeUndefined();
  });
  it.each([0, 2, 3, 4, 5, 8, 9, 10, 15])('does not invent timestamps for version %i', version => {
    const r = inspectUuid(`017f22e2-79b0-${version.toString(16)}cc3-98c4-dc0c0c07398f`);
    expect(r.version).toBe(version); expect(r.timestamp).toBeUndefined(); expect(r.node).toBeUndefined();
  });
  it('masks variant bits out of the clock sequence', () => {
    expect(inspectUuid(v1.replace('b3c8', '8000')).clockSequence).toBe(0);
    expect(inspectUuid(v1.replace('b3c8', 'bfff')).clockSequence).toBe(16383);
  });
  it('accepts the exact input limit and rejects larger inputs before parsing', () => {
    expect(inspectUuid(' '.repeat(164) + v1).canonical).toBe(v1);
    error(' '.repeat(165) + v1, 'limit'); error('x'.repeat(201), 'limit');
  });
  it.each(['', ' \n\t'])('rejects empty input %j', value => error(value, 'empty'));
  it.each(['hello', v1 + v1, v1.slice(1), v1 + '0', v1.replace('c', 'g'), v1.replace('-', '_'), v1.replace('-', ''), v1.replace('c', 'Ｃ'), v1.replace('ab', 'a b'), '{' + v1, v1 + '}', '{{' + v1 + '}}', `urn:uuid:{${v1}}`, `{urn:uuid:${v1}}`, `{${v1.replaceAll('-', '')}}`, `urn:uuid:${v1.replaceAll('-', '')}`, `urn:uuid: ${v1}`, `urn:guid:${v1}`, v1 + '\u0000'])('rejects malformed UUID %j', value => error(value, 'format'));
});
