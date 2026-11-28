import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  convertBase58,
  Base58Error,
  MAX_BASE58_BYTES,
  MAX_BASE58_INPUT,
  type Base58Options,
} from "../base58";
const options: Base58Options = {
  operation: "encode",
  representation: "hex",
  alphabet: "bitcoin",
};
const encode = (input: string, extra: Partial<Base58Options> = {}) =>
  convertBase58(input, { ...options, ...extra });
const decode = (input: string, extra: Partial<Base58Options> = {}) =>
  convertBase58(input, { ...options, operation: "decode", ...extra });

describe("plain Base58", () => {
  it.each([
    ["00", "1"],
    ["000000", "111"],
    ["000001", "112"],
    ["61", "2g"],
    ["626262", "a3gV"],
    ["636363", "aPEr"],
    [
      "73696d706c792061206c6f6e6720737472696e67",
      "2cFupjhnEsSn59qHXstmK2ffpLv2",
    ],
    ["48656c6c6f20576f726c6421", "2NEpo7TZRRrLZSi2U"],
  ])("matches Bitcoin vector %s", (hex, encoded) => {
    expect(encode(hex).output).toBe(encoded);
    expect(decode(encoded).output).toBe(hex);
    expect(decode(encoded).bytes).toBe(hex.length / 2);
  });
  it("uses the different Flickr ordering and never guesses an alphabet", () => {
    expect(encode("61", { alphabet: "flickr" }).output).toBe("2F");
    expect(decode("2F", { alphabet: "flickr" }).output).toBe("61");
    expect(decode("2F").output).not.toBe("61");
    expect(encode("00 00 61", { alphabet: "flickr" }).output).toBe("112F");
  });
  it.each(["你好 🌍", "\uFEFFhello", "\0\0hello\0", "a\r\nb\rc\n", " \t "])(
    "preserves UTF-8 text %j exactly",
    (text) => {
      const encoded = encode(text, { representation: "text" });
      expect(decode(encoded.output, { representation: "text" }).output).toBe(
        text,
      );
      expect(encoded.bytes).toBe(new TextEncoder().encode(text).length);
    },
  );
  it("accepts uppercase hex and ASCII byte separators", () => {
    expect(encode("00 FF\n01\tAB\r").bytes).toBe(4);
    expect(decode(encode("00 FF\n01\tAB\r").output).output).toBe("00ff01ab");
  });
  it.each(["0", "O", "I", "l", " ", "\n", "+", "=", "é", "😀"])(
    "rejects character %j with its position",
    (char) => {
      try {
        decode(`11${char}`);
        throw new Error("expected error");
      } catch (error) {
        expect(error).toBeInstanceOf(Base58Error);
        expect(error).toMatchObject({ code: "invalidCharacter", position: 3 });
      }
    },
  );
  it.each(["0", "abc", "0x61", "gg", "61-62", "61\u00a062"])(
    "rejects invalid hex %j",
    (hex) => {
      expect(() => encode(hex)).toThrow("invalidHex");
    },
  );
  it("reports empty input and unpaired Unicode surrogates", () => {
    expect(() => encode("")).toThrow("empty");
    expect(() => decode("")).toThrow("empty");
    expect(() => encode(" \t\n")).toThrow("empty");
    expect(() => encode("\ud800", { representation: "text" })).toThrow(
      "invalidUnicode",
    );
    expect(() => encode("\udfff", { representation: "text" })).toThrow(
      "invalidUnicode",
    );
  });
  it.each(["ff", "c080", "eda080", "f4908080", "e282"])(
    "rejects invalid UTF-8 %s but permits inspecting its bytes",
    (hex) => {
      const encoded = encode(hex).output;
      expect(() => decode(encoded, { representation: "text" })).toThrow(
        "invalidUtf8",
      );
      expect(decode(encoded).output).toBe(hex);
    },
  );
  it("enforces byte limits in both directions and counts UTF-8 bytes, not characters", () => {
    const hex = "ff".repeat(MAX_BASE58_BYTES);
    const encoded = encode(hex);
    expect(encoded.bytes).toBe(MAX_BASE58_BYTES);
    expect(decode(encoded.output).output).toBe(hex);
    expect(decode("1".repeat(MAX_BASE58_BYTES)).output).toBe(
      "00".repeat(MAX_BASE58_BYTES),
    );
    expect(() => decode("1".repeat(MAX_BASE58_BYTES + 1))).toThrow("byteLimit");
    expect(() => decode("z".repeat(encoded.output.length + 2))).toThrow(
      "byteLimit",
    );
    expect(() => encode(hex + "00")).toThrow("byteLimit");
    expect(
      encode("é".repeat(MAX_BASE58_BYTES / 2), { representation: "text" })
        .bytes,
    ).toBe(MAX_BASE58_BYTES);
    expect(() =>
      encode("é".repeat(MAX_BASE58_BYTES / 2) + "a", {
        representation: "text",
      }),
    ).toThrow("byteLimit");
  });
  it("checks the raw input budget before processing and supports exactly the limit", () => {
    expect(encode(" ".repeat(MAX_BASE58_INPUT - 2) + "61").output).toBe("2g");
    expect(() => encode(" ".repeat(MAX_BASE58_INPUT - 1) + "61")).toThrow(
      "inputLimit",
    );
    expect(() => decode("1".repeat(MAX_BASE58_INPUT + 1))).toThrow(
      "inputLimit",
    );
    expect(() =>
      encode("61", { alphabet: "__proto__" as Base58Options["alphabet"] }),
    ).toThrow("invalidAlphabet");
  });
  it.each(["bitcoin", "flickr"] as const)(
    "round trips 200 random byte arrays in %s",
    (alphabet) => {
      fc.assert(
        fc.property(
          fc.uint8Array({ minLength: 1, maxLength: 256 }),
          (bytes) => {
            const hex = Array.from(bytes, (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join("");
            expect(
              decode(encode(hex, { alphabet }).output, { alphabet }).output,
            ).toBe(hex);
          },
        ),
        { numRuns: 200 },
      );
    },
  );
});
