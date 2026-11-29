export const CRC_MAX_BYTES = 10 * 1024 * 1024;
export const CRC_MAX_TEXT = 200_000;
export const CRC_MAX_HEX = 600_000;
export type CrcErrorCode =
  "textLimit" | "hexLimit" | "hex" | "unicode" | "size";
export class CrcError extends Error {
  constructor(public code: CrcErrorCode) {
    super(code);
    this.name = "CrcError";
  }
}

export function crcTextBytes(text: string): Uint8Array {
  if (text.length > CRC_MAX_TEXT) throw new CrcError("textLimit");
  if (/\p{Surrogate}/u.test(text)) throw new CrcError("unicode");
  return new TextEncoder().encode(text);
}

export function crcHexBytes(text: string): Uint8Array {
  if (text.length > CRC_MAX_HEX) throw new CrcError("hexLimit");
  if (!/^[0-9a-fA-F \t\r\n]*$/.test(text)) throw new CrcError("hex");
  const compact = text.replace(/[ \t\r\n]/g, "");
  if (compact.length % 2) throw new CrcError("hex");
  const bytes = new Uint8Array(compact.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Number.parseInt(compact.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function makeTable(polynomial: number) {
  return Uint32Array.from({ length: 256 }, (_, value) => {
    let crc = value;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? polynomial : 0);
    return crc >>> 0;
  });
}
let tables: [Uint32Array, Uint32Array] | undefined;
export function formatCrc(value: number) {
  const hex = value.toString(16).toUpperCase().padStart(8, "0");
  const bytes = hex.match(/../g)!;
  return {
    hex,
    decimal: String(value),
    bigEndian: bytes.join(" "),
    littleEndian: [...bytes].reverse().join(" "),
  };
}
export function calculateCrc(bytes: Uint8Array) {
  if (bytes.byteLength > CRC_MAX_BYTES) throw new CrcError("size");
  tables ??= [makeTable(0xedb88320), makeTable(0x82f63b78)];
  const [ieee, castagnoli] = tables;
  let a = 0xffffffff,
    b = 0xffffffff;
  for (const byte of bytes) {
    a = (a >>> 8) ^ ieee[(a ^ byte) & 255];
    b = (b >>> 8) ^ castagnoli[(b ^ byte) & 255];
  }
  return {
    bytes: bytes.length,
    crc32: formatCrc((a ^ 0xffffffff) >>> 0),
    crc32c: formatCrc((b ^ 0xffffffff) >>> 0),
  };
}
