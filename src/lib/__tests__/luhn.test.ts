import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  processLuhn,
  LuhnError,
  LUHN_MAX_INPUT,
  LUHN_MAX_ROWS,
  type LuhnMode,
} from "../luhn";

function fails(input: string, mode: LuhnMode, code: string, line = 0) {
  expect(() => processLuhn(input, mode)).toThrow(LuhnError);
  try {
    processLuhn(input, mode);
  } catch (error) {
    expect(error).toMatchObject({ code, line });
  }
}

describe("Luhn checksum validation and generation", () => {
  it.each([
    "79927398713",
    "49927398716",
    "1234567812345670",
    "18",
    "00",
    "0000000000000000",
  ])("validates known checksum %s", (digits) =>
    expect(processLuhn(digits, "validate")[0].valid).toBe(true),
  );
  it.each(["79927398714", "49927398717", "1234567812345678", "19", "01"])(
    "reports checksum mismatch as a result for %s",
    (digits) => expect(processLuhn(digits, "validate")[0].valid).toBe(false),
  );
  it.each([
    ["7992739871", "3"],
    ["4992739871", "6"],
    ["123456781234567", "0"],
    ["1", "8"],
    ["0", "0"],
    ["12", "5"],
  ])("generates known digit for %s", (digits, expected) =>
    expect(processLuhn(digits, "generate")[0]).toMatchObject({
      digits,
      expected,
      completed: digits + expected,
    }),
  );
  it("preserves leading zeros, duplicates, physical lines and removes ASCII separators", () => {
    expect(
      processLuhn("\n  \r\n00-00 00\r\n7992 7398 714\n000000\n", "validate"),
    ).toEqual([
      {
        line: 3,
        digits: "000000",
        expected: "0",
        completed: "000000",
        valid: true,
      },
      {
        line: 4,
        digits: "79927398714",
        expected: "3",
        completed: "79927398713",
        valid: false,
      },
      {
        line: 5,
        digits: "000000",
        expected: "0",
        completed: "000000",
        valid: true,
      },
    ]);
  });
  it.each(["", "   ", "\n\r\n "])("rejects empty input %j", (input) =>
    fails(input, "validate", "empty"),
  );
  it.each([
    "12a3",
    "12\t3",
    "\t",
    "--",
    "１２３",
    "١٢٣",
    "12\u00a03",
    "12\r3",
    "12_3",
    "+123",
    "1.23",
  ])("rejects unsupported input %j", (input) =>
    fails(`00\n\n${input}`, "validate", "syntax", 3),
  );
  it("rejects too short or long numbers for each mode", () => {
    fails("1", "validate", "validateLength", 1);
    fails("1".repeat(65), "validate", "validateLength", 1);
    fails("1".repeat(64), "generate", "generateLength", 1);
    expect(processLuhn("0".repeat(64), "validate")[0].valid).toBe(true);
    expect(processLuhn("0".repeat(63), "generate")[0].completed).toBe(
      "0".repeat(64),
    );
  });
  it("preserves exact long identifiers beyond safe integer precision", () => {
    const payload = "9007199254740993".padEnd(63, "7");
    const row = processLuhn(payload, "generate")[0];
    expect(row.completed.slice(0, -1)).toBe(payload);
    expect(processLuhn(row.completed, "validate")[0].valid).toBe(true);
  });
  it("enforces exact input and record limits", () => {
    expect(
      processLuhn("00" + " ".repeat(LUHN_MAX_INPUT - 2), "validate"),
    ).toHaveLength(1);
    fails("00" + " ".repeat(LUHN_MAX_INPUT - 1), "validate", "inputLimit");
    const batch = Array.from({ length: LUHN_MAX_ROWS }, () => "00").join("\n");
    expect(processLuhn(batch, "validate")).toHaveLength(LUHN_MAX_ROWS);
    fails(batch + "\n\n00", "validate", "rowLimit", LUHN_MAX_ROWS + 2);
  });
  it("matches an independent weighted-sum reference and detects every single-digit change", () => {
    fc.assert(
      fc.property(
        fc.string({
          unit: fc.constantFrom(..."0123456789"),
          minLength: 1,
          maxLength: 63,
        }),
        fc.nat(),
        (payload, offset) => {
          const { completed } = processLuhn(payload, "generate")[0];
          const sum = [...completed].reduce((total, char, index) => {
            const value =
              Number(char) * ((completed.length - index) % 2 === 0 ? 2 : 1);
            return total + Math.floor(value / 10) + (value % 10);
          }, 0);
          expect(sum % 10).toBe(0);
          const index = offset % completed.length;
          const mutated =
            completed.slice(0, index) +
            ((Number(completed[index]) + 1) % 10) +
            completed.slice(index + 1);
          expect(processLuhn(mutated, "validate")[0].valid).toBe(false);
        },
      ),
      { numRuns: 300 },
    );
  });
});
