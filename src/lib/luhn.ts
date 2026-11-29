export const LUHN_MAX_INPUT = 100_000;
export const LUHN_MAX_ROWS = 2_000;
export type LuhnMode = "validate" | "generate";
export type LuhnErrorCode =
  | "empty"
  | "inputLimit"
  | "rowLimit"
  | "syntax"
  | "validateLength"
  | "generateLength";

export class LuhnError extends Error {
  constructor(
    public code: LuhnErrorCode,
    public line = 0,
  ) {
    super(code);
    this.name = "LuhnError";
  }
}

export interface LuhnRow {
  line: number;
  digits: string;
  expected: string;
  completed: string;
  valid: boolean;
}

// Work on individual digits to preserve leading zeros and long identifiers.
function checkDigit(payload: string): string {
  let sum = 0;
  let double = true;
  for (let i = payload.length - 1; i >= 0; i--) {
    let digit = payload.charCodeAt(i) - 48;
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return String((10 - (sum % 10)) % 10);
}

export function processLuhn(input: string, mode: LuhnMode): LuhnRow[] {
  if (input.length > LUHN_MAX_INPUT) throw new LuhnError("inputLimit");
  const rows: LuhnRow[] = [];
  for (const [index, source] of input.split(/\r?\n/).entries()) {
    if (/^ *$/.test(source)) continue;
    const line = index + 1;
    if (rows.length >= LUHN_MAX_ROWS) throw new LuhnError("rowLimit", line);
    const digits = source.replace(/[ -]/g, "");
    if (!/^[0-9]+$/.test(digits)) throw new LuhnError("syntax", line);
    if (mode === "validate" && (digits.length < 2 || digits.length > 64))
      throw new LuhnError("validateLength", line);
    if (mode === "generate" && digits.length > 63)
      throw new LuhnError("generateLength", line);
    const payload = mode === "validate" ? digits.slice(0, -1) : digits;
    const expected = checkDigit(payload);
    const completed = payload + expected;
    rows.push({
      line,
      digits,
      expected,
      completed,
      valid: mode === "generate" || digits === completed,
    });
  }
  if (!rows.length) throw new LuhnError("empty");
  return rows;
}

export const LUHN_VALIDATE_EXAMPLE = "7992 7398 713\n79927398714\n0000-0000";
export const LUHN_GENERATE_EXAMPLE = "7992739871\n123456781234567\n0000";
