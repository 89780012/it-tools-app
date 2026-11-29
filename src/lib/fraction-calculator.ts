export type Fraction = { numerator: bigint; denominator: bigint };
export const fractionOperations = ['add', 'subtract', 'multiply', 'divide'] as const;
export type FractionOperation = typeof fractionOperations[number];
export type FractionErrorCode = 'empty' | 'syntax' | 'inputLimit' | 'digitLimit' | 'zeroDenominator' | 'divisionByZero' | 'operation';
export class FractionError extends Error {
  constructor(public code: FractionErrorCode, public field: 'left' | 'right' | 'operation' = 'left') { super(code); }
}
const abs = (n: bigint) => n < 0n ? -n : n;
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
function reduce(numerator: bigint, denominator: bigint): Fraction {
  const factor = gcd(numerator, denominator) * (denominator < 0n ? -1n : 1n);
  return { numerator: numerator / factor, denominator: denominator / factor };
}

/** Strict ASCII integers, finite decimals or integer/integer fractions. No float conversion. */
export function parseFraction(input: string, field: 'left' | 'right' = 'left'): Fraction {
  const fail = (code: FractionErrorCode): never => { throw new FractionError(code, field); };
  if (input.length > 500) fail('inputLimit');
  const value = input.trim();
  if (!value) fail('empty');
  const fraction = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(value);
  if (fraction) {
    if (fraction.slice(1).some(part => part.replace(/^[+-]/, '').length > 200)) fail('digitLimit');
    const n = BigInt(fraction[1]), d = BigInt(fraction[2]);
    if (!d) fail('zeroDenominator');
    return reduce(n, d);
  }
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) fail('syntax');
  const digits = value.replace(/[+.-]/g, '');
  if (digits.length > 200) fail('digitLimit');
  const decimals = value.includes('.') ? value.split('.')[1].length : 0;
  return reduce(BigInt(`${value.startsWith('-') ? '-' : ''}${digits}`), 10n ** BigInt(decimals));
}
export function formatFraction(value: Fraction): string {
  return value.denominator === 1n ? String(value.numerator) : `${value.numerator}/${value.denominator}`;
}
export function mixedFraction({ numerator: n, denominator: d }: Fraction): string {
  const whole = abs(n) / d, rest = abs(n) % d, sign = n < 0n ? '-' : '';
  if (!rest) return `${sign}${whole}`;
  return `${sign}${whole ? `${whole} ` : ''}${rest}/${d}`;
}
export function decimalFraction({ numerator: n, denominator: d }: Fraction): { text: string; truncated: boolean } {
  const head = `${n < 0n ? '-' : ''}${abs(n) / d}`;
  let rest = abs(n) % d, digits = '';
  const positions = new Map<bigint, number>();
  while (rest) {
    const repeat = positions.get(rest);
    if (repeat !== undefined) return { text: `${head}.${digits.slice(0, repeat)}(${digits.slice(repeat)})`, truncated: false };
    if (digits.length === 100) return { text: `${head}.${digits}…`, truncated: true };
    positions.set(rest, digits.length);
    rest *= 10n; digits += String(rest / d); rest %= d;
  }
  return { text: `${head}${digits ? `.${digits}` : ''}`, truncated: false };
}
export function calculateFraction(left: string, right: string, operation: FractionOperation) {
  const a = parseFraction(left, 'left'), b = parseFraction(right, 'right');
  let result: Fraction;
  switch (operation) {
    case 'add': result = reduce(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator); break;
    case 'subtract': result = reduce(a.numerator * b.denominator - b.numerator * a.denominator, a.denominator * b.denominator); break;
    case 'multiply': result = reduce(a.numerator * b.numerator, a.denominator * b.denominator); break;
    case 'divide':
      if (!b.numerator) throw new FractionError('divisionByZero', 'right');
      result = reduce(a.numerator * b.denominator, a.denominator * b.numerator); break;
    default: throw new FractionError('operation', 'operation');
  }
  const symbol = { add: '+', subtract: '−', multiply: '×', divide: '÷' }[operation];
  return { equation: `(${formatFraction(a)}) ${symbol} (${formatFraction(b)}) = ${formatFraction(result)}`,
    fraction: formatFraction(result), mixed: mixedFraction(result), decimal: decimalFraction(result), value: result };
}
