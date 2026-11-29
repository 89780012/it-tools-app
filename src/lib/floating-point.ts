export type FloatWidth = 32 | 64;
export type FloatMode = 'decimal' | 'hex' | 'binary';
export class FloatError extends Error {
  constructor(public code: 'empty' | 'limit' | 'decimal' | 'hex' | 'binary') { super(code); }
}
export interface FloatResult {
  decimal: string;
  hex: string;
  binary: string;
  sign: string;
  exponentBits: string;
  fractionBits: string;
  storedExponent: number;
  exponent: number | null;
  significand: string | null;
  kind: 'normal' | 'subnormal' | 'zero' | 'infinity' | 'nan';
}
/** Words are always most significant bit/byte first. Preserve raw NaN payloads
 * when decoding; never round-trip the decoded Number through a float write. */
export function convertFloat(source: string, width: FloatWidth, mode: FloatMode): FloatResult {
  if (source.length > 200) throw new FloatError('limit');
  const value = source.trim();
  if (!value) throw new FloatError('empty');
  const buffer = new ArrayBuffer(width / 8), view = new DataView(buffer);
  let word: bigint;
  if (mode === 'decimal') {
    if (!/^(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[+-]?Infinity|NaN)$/i.test(value)) throw new FloatError('decimal');
    const lower = value.toLowerCase();
    const number = lower === 'nan' ? NaN : /^[+-]?infinity$/.test(lower) ? (lower[0] === '-' ? -Infinity : Infinity) : Number(value);
    // An overflowing decimal literal is likely a typo; explicit Infinity is accepted.
    if (!Number.isFinite(number) && !/^(?:[+-]?infinity|nan)$/.test(lower)) throw new FloatError('decimal');
    if (Number.isNaN(number)) {
      word = width === 32 ? 0x7fc00000n : 0x7ff8000000000000n;
    } else {
      if (width === 32) view.setFloat32(0, number, false); else view.setFloat64(0, number, false);
      word = width === 32 ? BigInt(view.getUint32(0, false)) : view.getBigUint64(0, false);
    }
  } else {
    const digits = value.replace(mode === 'hex' ? /^0x/i : /^0b/i, '');
    if (digits.length !== (mode === 'hex' ? width / 4 : width) || !(mode === 'hex' ? /^[\da-f]+$/i : /^[01]+$/).test(digits)) throw new FloatError(mode);
    word = BigInt(`${mode === 'hex' ? '0x' : '0b'}${digits}`);
  }
  if (width === 32) view.setUint32(0, Number(word), false); else view.setBigUint64(0, word, false);
  const number = width === 32 ? view.getFloat32(0, false) : view.getFloat64(0, false);
  const binary = word.toString(2).padStart(width, '0');
  const exponentLength = width === 32 ? 8 : 11, bias = width === 32 ? 127 : 1023;
  const exponentBits = binary.slice(1, 1 + exponentLength), fractionBits = binary.slice(1 + exponentLength);
  const storedExponent = parseInt(exponentBits, 2), fraction = BigInt(`0b${fractionBits}`);
  const special = storedExponent === 2 ** exponentLength - 1;
  const kind = special ? (fraction === 0n ? 'infinity' : 'nan') : storedExponent === 0 ? (fraction === 0n ? 'zero' : 'subnormal') : 'normal';
  return {
    decimal: Object.is(number, -0) ? '-0' : String(number),
    hex: word.toString(16).padStart(width / 4, '0').toUpperCase(), binary,
    sign: binary[0], exponentBits, fractionBits, storedExponent,
    exponent: special || kind === 'zero' ? null : (storedExponent || 1) - bias,
    significand: special ? null : `${storedExponent === 0 ? '0' : '1'}.${fractionBits}`,
    kind,
  };
}
