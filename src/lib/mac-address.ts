export const MAC_INPUT_LIMIT = 100;
export type MacErrorCode = 'empty' | 'inputLimit' | 'syntax';
export class MacError extends Error {
  constructor(public code: MacErrorCode) { super(code); this.name = 'MacError'; }
}
export type MacFormat = 'colon' | 'hyphen' | 'dotted' | 'plain' | 'eui64';
export type MacResult = ReturnType<typeof parseMacAddress>;

/** Parse exactly 48 bits. Never silently strip malformed or mixed separators. */
export function parseMacAddress(input: string) {
  if (input.length > MAC_INPUT_LIMIT) throw new MacError('inputLimit');
  const value = input.trim();
  if (!value) throw new MacError('empty');
  if (!/^(?:[\da-f]{12}|(?:[\da-f]{2}:){5}[\da-f]{2}|(?:[\da-f]{2}-){5}[\da-f]{2}|(?:[\da-f]{4}\.){2}[\da-f]{4})$/i.test(value)) throw new MacError('syntax');
  const plain = value.replace(/[:.\-]/g, '').toLowerCase();
  const bytes = plain.match(/../g)!;
  const first = parseInt(bytes[0], 16);
  const extended = [(first ^ 2).toString(16).padStart(2, '0'), ...bytes.slice(1, 3), 'ff', 'fe', ...bytes.slice(3)].join('');
  return {
    formats: {
      colon: bytes.join(':'), hyphen: bytes.join('-'),
      dotted: plain.match(/.{4}/g)!.join('.'), plain,
      eui64: extended.match(/.{4}/g)!.join(':'),
    },
    firstByteBits: first.toString(2).padStart(8, '0'),
    multicast: !!(first & 1), local: !!(first & 2),
    special: plain === 'ffffffffffff' ? 'broadcast' : plain === '000000000000' ? 'zero' : 'ordinary',
  };
}
