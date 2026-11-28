/** Plain Base58, without a version byte or Base58Check checksum. */
export const MAX_BASE58_INPUT = 10_000;
export const MAX_BASE58_BYTES = 2_048;
export const BASE58_ALPHABETS = {
  bitcoin: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
  flickr: "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
} as const;
export type Base58Options = {
  operation: "encode" | "decode";
  representation: "text" | "hex";
  alphabet: keyof typeof BASE58_ALPHABETS;
};
export type Base58ErrorCode =
  | "empty"
  | "inputLimit"
  | "byteLimit"
  | "invalidHex"
  | "invalidUnicode"
  | "invalidCharacter"
  | "invalidUtf8"
  | "invalidAlphabet";
export class Base58Error extends Error {
  constructor(
    public code: Base58ErrorCode,
    public position = 1,
  ) {
    super(code);
    this.name = "Base58Error";
  }
}

function encode(bytes: Uint8Array, alphabet: string): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let encoded = "";
  while (value > 0n) {
    encoded = alphabet[Number(value % 58n)] + encoded;
    value /= 58n;
  }
  return alphabet[0].repeat(zeros) + encoded;
}

function decode(input: string, alphabet: string): Uint8Array {
  let zeros = 0;
  while (zeros < input.length && input[zeros] === alphabet[0]) zeros++;
  let value = 0n;
  for (let i = 0; i < input.length; i++) {
    const digit = alphabet.indexOf(input[i]);
    if (digit < 0) throw new Base58Error("invalidCharacter", i + 1);
    value = value * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  while (value > 0n) {
    bytes.push(Number(value & 255n));
    value >>= 8n;
  }
  if (bytes.length + zeros > MAX_BASE58_BYTES)
    throw new Base58Error("byteLimit");
  return Uint8Array.from([...Array<number>(zeros).fill(0), ...bytes.reverse()]);
}

export function convertBase58(
  input: string,
  options: Base58Options,
): { output: string; bytes: number } {
  if (input.length > MAX_BASE58_INPUT) throw new Base58Error("inputLimit");
  if (!input.length) throw new Base58Error("empty");
  const alphabet = BASE58_ALPHABETS[options.alphabet];
  if (typeof alphabet !== "string") throw new Base58Error("invalidAlphabet");
  if (options.operation === "encode") {
    let bytes: Uint8Array;
    if (options.representation === "hex") {
      const hex = input.replace(/[\t\n\r ]/g, "");
      if (!hex) throw new Base58Error("empty");
      if (!/^(?:[a-fA-F0-9]{2})+$/.test(hex))
        throw new Base58Error("invalidHex");
      if (hex.length / 2 > MAX_BASE58_BYTES) throw new Base58Error("byteLimit");
      bytes = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
    } else {
      for (const char of input) {
        const point = char.codePointAt(0)!;
        if (point >= 0xd800 && point <= 0xdfff)
          throw new Base58Error("invalidUnicode");
      }
      bytes = new TextEncoder().encode(input);
      if (bytes.length > MAX_BASE58_BYTES) throw new Base58Error("byteLimit");
    }
    return { output: encode(bytes, alphabet), bytes: bytes.length };
  }
  const bytes = decode(input, alphabet);
  if (options.representation === "hex")
    return {
      output: Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
      bytes: bytes.length,
    };
  try {
    return {
      output: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        bytes,
      ),
      bytes: bytes.length,
    };
  } catch {
    throw new Base58Error("invalidUtf8");
  }
}
