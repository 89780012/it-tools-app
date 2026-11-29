import { describe, expect, it } from 'vitest';
import { parseMacAddress as parse, MacError, MAC_INPUT_LIMIT, type MacErrorCode } from '../mac-address';

function fails(value: string, code: MacErrorCode) {
  expect(() => parse(value)).toThrow(MacError);
  try { parse(value); } catch (error) { expect(error).toMatchObject({ code }); }
}
describe('48-bit MAC address conversion', () => {
  it.each(['00:1A:2b:3C:4d:5E', '00-1A-2B-3C-4D-5E', '001a.2B3c.4d5E', '001A2b3C4d5e', '\n 001a2b3c4d5e\t'])('normalizes %j without losing leading zeros', value => {
    expect(parse(value)).toEqual({
      formats: { colon: '00:1a:2b:3c:4d:5e', hyphen: '00-1a-2b-3c-4d-5e', dotted: '001a.2b3c.4d5e', plain: '001a2b3c4d5e', eui64: '021a:2bff:fe3c:4d5e' },
      firstByteBits: '00000000', multicast: false, local: false, special: 'ordinary',
    });
  });
  it.each([
    ['00:00:00:00:00:00', '0200:00ff:fe00:0000', false, false, 'zero'],
    ['ff:ff:ff:ff:ff:ff', 'fdff:ffff:feff:ffff', true, true, 'broadcast'],
    ['02:00:00:00:00:01', '0000:00ff:fe00:0001', false, true, 'ordinary'],
    ['01:00:5e:00:00:01', '0300:5eff:fe00:0001', true, false, 'ordinary'],
    ['33:33:00:00:00:01', '3133:00ff:fe00:0001', true, true, 'ordinary'],
    ['00:25:96:12:34:56', '0225:96ff:fe12:3456', false, false, 'ordinary'],
  ])('matches independent flags and EUI-64 vector %s', (value, eui64, multicast, local, special) => {
    expect(parse(value)).toMatchObject({ formats: { eui64 }, multicast, local, special });
  });
  it('checks every first octet and round-trips all MAC formats with fixed remaining octets', () => {
    for (let first = 0; first < 256; first++) {
      const hex = first.toString(16).padStart(2, '0');
      const result = parse(`${hex}0180ab00fe`);
      expect(result.multicast).toBe(first % 2 === 1);
      expect(result.local).toBe(Math.floor(first / 2) % 2 === 1);
      expect(parseInt(result.firstByteBits, 2)).toBe(first);
      for (const key of ['plain', 'colon', 'hyphen', 'dotted'] as const) expect(parse(result.formats[key])).toEqual(result);
      const bytes = result.formats.eui64.replace(/:/g, '').match(/../g)!.map(value => parseInt(value, 16));
      expect(bytes.slice(1)).toEqual([1, 128, 255, 254, 171, 0, 254]);
      expect(bytes[0]).toBe(result.local ? first - 2 : first + 2);
    }
  });
  it.each(['', ' \n\t'])('rejects empty input %j', value => fails(value, 'empty'));
  it.each([
    '0:1a:2b:3c:4d:5e', '00:1a:2b:3c:4d', '00:1a:2b:3c:4d:5e:6f', '001a2b3c4d5', '001a2b3c4d5ef',
    '00:1a-2b:3c:4d:5e', '00.1a.2b.3c.4d.5e', '001a:2b3c:4d5e', '001a-2b3c-4d5e', '001a.2b3c.4d5g',
    '00 1a 2b 3c 4d 5e', '0x001a2b3c4d5e', '00:1a:2b:3c:4d:5e/48', '00:1a:2b:3c:4d:5e\n00:00:00:00:00:00',
    '００１ａ２ｂ３ｃ４ｄ５ｅ', '00：1a：2b：3c：4d：5e', '00\u200b1a2b3c4d5e', '001a2b3c4d5e\0',
    '021a:2bff:fe3c:4d5e', '<script>001a2b3c4d5e</script>',
  ])('rejects malformed, extended or ambiguous input %j', value => fails(value, 'syntax'));
  it('enforces the exact UTF-16 limit before trimming', () => {
    expect(parse('001a2b3c4d5e'.padEnd(MAC_INPUT_LIMIT)).formats.plain).toBe('001a2b3c4d5e');
    fails('001a2b3c4d5e'.padEnd(MAC_INPUT_LIMIT + 1), 'inputLimit');
    fails(' '.repeat(MAC_INPUT_LIMIT + 1), 'inputLimit');
  });
});
