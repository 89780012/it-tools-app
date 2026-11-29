// Country lengths supported by this tool. This is an explicit coverage table,
// not a promise to include every future entry in the SWIFT IBAN Registry.
export const IBAN_LENGTHS: Readonly<Record<string, number>> = Object.freeze({
  AD:24, AE:23, AL:28, AT:20, AZ:28, BA:20, BE:16, BG:22, BH:22, BR:29,
  BY:28, CH:21, CR:22, CY:28, CZ:24, DE:22, DK:18, DO:28, EE:20, EG:29,
  ES:24, FI:18, FO:18, FR:27, GB:22, GE:22, GI:23, GL:18, GR:27, GT:28,
  HR:21, HU:28, IE:22, IL:23, IQ:23, IS:26, IT:27, JO:30, KW:30, KZ:20,
  LB:28, LC:32, LI:21, LT:20, LU:20, LV:21, MC:27, MD:24, ME:22, MK:19,
  MR:27, MT:31, MU:30, NL:18, NO:15, PK:24, PL:28, PS:29, PT:25, QA:29,
  RO:24, RS:22, SA:24, SC:31, SE:24, SI:19, SK:24, SM:27, ST:25, SV:28,
  TL:23, TN:24, TR:26, UA:29, VA:22, VG:24, XK:20,
});

export type IbanErrorCode = 'empty' | 'inputLimit' | 'syntax' | 'country' | 'length';
export class IbanError extends Error {
  constructor(public code: IbanErrorCode, public expected = 0, public actual = 0) { super(code); }
}
export interface IbanResult {
  compact: string; grouped: string; country: string; length: number;
  checkDigits: string; expectedDigits: string; remainder: number; valid: boolean;
}

// Streaming decimal remainder: never convert the entire account into a Number.
function mod97(value: string): number {
  let remainder = 0;
  for (const char of value) {
    const code = char.charCodeAt(0);
    remainder = code >= 65 ? (remainder * 100 + code - 55) % 97 : (remainder * 10 + code - 48) % 97;
  }
  return remainder;
}

export function inspectIban(input: string): IbanResult {
  if (input.length > 200) throw new IbanError('inputLimit');
  // Only explicitly permitted display separators are ignored. Unicode letters,
  // punctuation and invisible directional characters are rejected before casing.
  const stripped = input.replace(/[ \t\r\n\u00a0]/g, '');
  if (!stripped) throw new IbanError('empty');
  if (!/^[A-Za-z]{2}[0-9]{2}[A-Za-z0-9]+$/.test(stripped)) throw new IbanError('syntax');
  const compact = stripped.toUpperCase(), country = compact.slice(0, 2);
  const expectedLength = IBAN_LENGTHS[country];
  if (!expectedLength) throw new IbanError('country');
  if (compact.length !== expectedLength) throw new IbanError('length', expectedLength, compact.length);
  const checkDigits = compact.slice(2, 4);
  const expectedDigits = String(98 - mod97(compact.slice(4) + country + '00')).padStart(2, '0');
  const remainder = mod97(compact.slice(4) + compact.slice(0, 4));
  return { compact, grouped: compact.match(/.{1,4}/g)!.join(' '), country, length: compact.length,
    checkDigits, expectedDigits, remainder, valid: checkDigits === expectedDigits && remainder === 1 };
}
