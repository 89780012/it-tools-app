export type CrtErrorCode = 'empty' | 'inputLimit' | 'rowLimit' | 'syntax' | 'digitLimit' | 'modulus';
export class CrtError extends Error {
  constructor(public code: CrtErrorCode, public line = 0) { super(code); }
}

const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;
function extendedGcd(a: bigint, b: bigint) {
  let x = 1n, nextX = 0n;
  while (b) {
    const q = a / b;
    [a, b] = [b, a - q * b];
    [x, nextX] = [nextX, x - q * nextX];
  }
  return { gcd: a, x };
}

/** Generalized CRT: merge congruences without assuming coprime moduli. */
export function solveChineseRemainder(input: string) {
  if (input.length > 8192) throw new CrtError('inputLimit');
  const entries = input.split(/\r\n|\n|\r/).map((text, i) => ({ text: text.trim(), line: i + 1 })).filter(row => row.text);
  if (!entries.length) throw new CrtError('empty');
  if (entries.length > 20) throw new CrtError('rowLimit');
  // Validate every row before attempting to solve, even if an earlier pair conflicts.
  const rows = entries.map(({ text, line }) => {
    const match = /^([+-]?[0-9]+)(?:[ \t]*,[ \t]*|[ \t]+)([+-]?[0-9]+)$/.exec(text);
    if (!match) throw new CrtError('syntax', line);
    if (match.slice(1).some(value => value.replace(/^[+-]/, '').length > 100)) throw new CrtError('digitLimit', line);
    const a = BigInt(match[1]), m = BigInt(match[2]);
    if (m < 2n) throw new CrtError('modulus', line);
    return { line, input: String(a), residue: String(mod(a, m)), modulus: String(m) };
  });
  let residue = 0n, period = 1n;
  for (const row of rows) {
    const r = BigInt(row.residue), m = BigInt(row.modulus);
    const { gcd, x } = extendedGcd(period, m);
    const difference = r - residue;
    if (difference % gcd !== 0n) return {
      solution: null, period: null, rows,
      conflict: { line: row.line, gcd: String(gcd), difference: String(difference), remainder: String(mod(difference, gcd)) },
      checks: [],
    };
    const reduced = m / gcd;
    const step = mod((difference / gcd) * x, reduced);
    residue += period * step;
    period *= reduced;
    residue = mod(residue, period);
  }
  return {
    solution: String(residue), period: String(period), rows, conflict: null,
    checks: rows.map(row => ({ line: row.line, remainder: String(mod(residue, BigInt(row.modulus))) })),
  };
}
