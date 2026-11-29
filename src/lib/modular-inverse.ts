export type InverseField = 'value' | 'modulus';
export type InverseErrorCode = 'empty' | 'syntax' | 'inputLimit' | 'digitLimit' | 'modulus';

export class ModularInverseError extends Error {
  constructor(public code: InverseErrorCode, public field: InverseField) { super(code); }
}

function parseInteger(input: string, field: InverseField): bigint {
  const fail = (code: InverseErrorCode): never => { throw new ModularInverseError(code, field); };
  if (input.length > 500) fail('inputLimit');
  const text = input.trim();
  if (!text) fail('empty');
  if (!/^[+-]?\d+$/.test(text)) fail('syntax');
  if (text.replace(/^[+-]/, '').length > 200) fail('digitLimit');
  return BigInt(text);
}

/** Extended Euclid with exact BigInt arithmetic, including negative and zero a. */
export function calculateModularInverse(value: string, modulus: string) {
  const a = parseInteger(value, 'value'), m = parseInteger(modulus, 'modulus');
  if (m < 2n) throw new ModularInverseError('modulus', 'modulus');
  let oldR = a < 0n ? -a : a, r = m;
  let oldX = 1n, x = 0n, oldY = 0n, y = 1n;
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldX, x] = [x, oldX - q * x];
    [oldY, y] = [y, oldY - q * y];
  }
  const coefficient = a < 0n ? -oldX : oldX;
  const normalized = ((a % m) + m) % m;
  const inverse = oldR === 1n ? ((coefficient % m) + m) % m : null;
  return {
    a: String(a), modulus: String(m), normalized: String(normalized),
    gcd: String(oldR), x: String(coefficient), y: String(oldY),
    inverse: inverse === null ? null : String(inverse),
    identity: `(${a}) × (${coefficient}) + (${m}) × (${oldY}) = ${oldR}`,
    verification: inverse === null ? null : `(${normalized} × ${inverse}) mod ${m} = ${(normalized * inverse) % m}`,
  };
}
