import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  calculateCrc,
  crcTextBytes,
  crcHexBytes,
  CrcError,
  CRC_MAX_BYTES,
  CRC_MAX_TEXT,
  CRC_MAX_HEX,
} from "../crc";

// Independent MSB-first, bit-at-a-time model using the normal polynomial.
function reference(bytes: Uint8Array, polynomial: number) {
  const reverse = (value: number, bits: number) => {
    let result = 0;
    for (let i = 0; i < bits; i++) {
      result = (result << 1) | (value & 1);
      value >>>= 1;
    }
    return result >>> 0;
  };
  let register = 0xffffffff;
  for (const byte of bytes) {
    register ^= reverse(byte, 8) << 24;
    for (let i = 0; i < 8; i++)
      register = (register << 1) ^ (register & 0x80000000 ? polynomial : 0);
  }
  return (reverse(register, 32) ^ 0xffffffff) >>> 0;
}
function error(fn: () => unknown, code: string) {
  expect(fn).toThrow(CrcError);
  try {
    fn();
  } catch (caught) {
    expect((caught as CrcError).code).toBe(code);
  }
}
describe("CRC checksum algorithms", () => {
  it("matches the published ASCII check vectors and unsigned representations", () => {
    const result = calculateCrc(crcTextBytes("123456789"));
    expect(result).toEqual({
      bytes: 9,
      crc32: {
        hex: "CBF43926",
        decimal: "3421780262",
        bigEndian: "CB F4 39 26",
        littleEndian: "26 39 F4 CB",
      },
      crc32c: {
        hex: "E3069283",
        decimal: "3808858755",
        bigEndian: "E3 06 92 83",
        littleEndian: "83 92 06 E3",
      },
    });
  });
  it.each([
    [new Uint8Array(), "00000000", "00000000"],
    [new Uint8Array(32), "190A55AD", "8A9136AA"],
    [new Uint8Array(32).fill(255), "FF6CAB0B", "62A8AB43"],
    [Uint8Array.from({ length: 32 }, (_, i) => i), "91267E8A", "46DD794E"],
  ])("matches binary vectors for %j", (bytes, crc32, crc32c) => {
    const result = calculateCrc(bytes);
    expect(result.crc32.hex).toBe(crc32);
    expect(result.crc32c.hex).toBe(crc32c);
  });
  it("agrees with independent normal-polynomial bit processing for arbitrary byte arrays", () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 512 }), (bytes) => {
        const result = calculateCrc(bytes);
        expect(Number(result.crc32.decimal)).toBe(reference(bytes, 0x04c11db7));
        expect(Number(result.crc32c.decimal)).toBe(
          reference(bytes, 0x1edc6f41),
        );
      }),
      { numRuns: 200, seed: 124 },
    );
  });
  it("honors typed-array offsets and never mutates data", () => {
    const data = Uint8Array.from([255, 49, 50, 51, 255]),
      snapshot = [...data];
    expect(calculateCrc(data.subarray(1, 4))).toEqual(
      calculateCrc(crcTextBytes("123")),
    );
    expect([...data]).toEqual(snapshot);
  });
  it("accepts the exact file byte limit and rejects one byte beyond it", () => {
    const bytes = new Uint8Array(CRC_MAX_BYTES + 1);
    expect(calculateCrc(bytes.subarray(1)).bytes).toBe(CRC_MAX_BYTES);
    error(() => calculateCrc(bytes), "size");
  });
});
describe("CRC input conversion", () => {
  it("encodes Unicode as UTF-8, retaining whitespace, NUL and an explicit BOM", () => {
    expect([...crcTextBytes("中😀")]).toEqual([
      0xe4, 0xb8, 0xad, 0xf0, 0x9f, 0x98, 0x80,
    ]);
    expect([...crcTextBytes("\uFEFF\0\r\n ")]).toEqual([
      239, 187, 191, 0, 13, 10, 32,
    ]);
    expect(crcTextBytes("").length).toBe(0);
  });
  it.each(["\uD800", "\uDC00", "a\uD800b", "😀\uDFFF"])(
    "rejects malformed UTF-16 %j",
    (value) => error(() => crcTextBytes(value), "unicode"),
  );
  it("limits text by UTF-16 units, including astral characters", () => {
    expect(crcTextBytes("a".repeat(CRC_MAX_TEXT)).length).toBe(CRC_MAX_TEXT);
    expect(crcTextBytes("😀".repeat(CRC_MAX_TEXT / 2)).length).toBe(
      CRC_MAX_TEXT * 2,
    );
    error(() => crcTextBytes("a".repeat(CRC_MAX_TEXT + 1)), "textLimit");
  });
  it("decodes mixed-case hex and ignores only documented ASCII whitespace", () => {
    expect([...crcHexBytes("00 aB\tCD\r\n ef")]).toEqual([0, 171, 205, 239]);
    expect(crcHexBytes(" \t\r\n")).toEqual(new Uint8Array());
    expect(crcHexBytes("")).toEqual(new Uint8Array());
    expect(calculateCrc(crcHexBytes("31 32 33 34 35 36 37 38 39"))).toEqual(
      calculateCrc(crcTextBytes("123456789")),
    );
  });
  it.each([
    "0",
    "123",
    "0x12",
    "AA:BB",
    "AA,BB",
    "GG",
    "ＡＡ",
    "ab\u00A0cd",
    "ab\vcd",
    "-12",
  ])("rejects malformed hex %j", (value) =>
    error(() => crcHexBytes(value), "hex"),
  );
  it("limits raw hexadecimal input before removing whitespace", () => {
    expect(crcHexBytes("ab".repeat(CRC_MAX_HEX / 2)).length).toBe(
      CRC_MAX_HEX / 2,
    );
    expect(crcHexBytes(" ".repeat(CRC_MAX_HEX)).length).toBe(0);
    error(() => crcHexBytes(" ".repeat(CRC_MAX_HEX + 1)), "hexLimit");
  });
});
