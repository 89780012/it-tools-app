export const SRI_MAX_BYTES = 10 * 1024 * 1024;
export const SRI_MAX_TEXT = 1_000_000;
export const SRI_EXAMPLE = 'console.log("Hello, SRI!");\n';
export const SRI_ALGORITHMS = ['sha256', 'sha384', 'sha512'] as const;
export type SriAlgorithm = typeof SRI_ALGORITHMS[number];
export type SriErrorCode = 'textLimit' | 'size' | 'metadataLimit' | 'metadataFormat' | 'unavailable';
export class SriError extends Error {
  constructor(public code: SriErrorCode) { super(code); }
}
export type SriToken = { algorithm: SriAlgorithm; integrity: string };
export type SriResult = {
  bytes: number;
  tokens: SriToken[];
  verification?: { algorithm: SriAlgorithm; matches: boolean };
};

// This intentionally accepts a documented subset: canonical, padded standard
// Base64 digests, with no SRI options or unsupported algorithms.
export function parseSriMetadata(source: string): SriToken[] {
  if (source.length > 8192) throw new SriError('metadataLimit');
  const trimmed = source.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '');
  if (!trimmed) return [];
  const parts = trimmed.split(/[\t\n\f\r ]+/);
  if (parts.length > 100) throw new SriError('metadataLimit');
  return parts.map(integrity => {
    const match = /^(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})$/.exec(integrity);
    if (!match) throw new SriError('metadataFormat');
    const algorithm = match[1] as SriAlgorithm;
    let decoded: string;
    try { decoded = atob(match[2]); } catch { throw new SriError('metadataFormat'); }
    if (decoded.length !== { sha256: 32, sha384: 48, sha512: 64 }[algorithm] || btoa(decoded) !== match[2]) {
      throw new SriError('metadataFormat');
    }
    return { algorithm, integrity };
  });
}

export function sriTextBytes(text: string): Uint8Array<ArrayBuffer> {
  if (text.length > SRI_MAX_TEXT) throw new SriError('textLimit');
  return new TextEncoder().encode(text);
}

export function verifySri(tokens: SriToken[], expected: SriToken[]): SriResult['verification'] {
  if (!expected.length) return undefined;
  const algorithm = [...SRI_ALGORITHMS].reverse().find(a => expected.some(token => token.algorithm === a))!;
  const actual = tokens.find(token => token.algorithm === algorithm)!.integrity;
  return { algorithm, matches: expected.some(token => token.algorithm === algorithm && token.integrity === actual) };
}

export async function generateSri(bytes: Uint8Array<ArrayBuffer>, metadata = ''): Promise<SriResult> {
  if (bytes.byteLength > SRI_MAX_BYTES) throw new SriError('size');
  const expected = parseSriMetadata(metadata);
  if (!globalThis.crypto?.subtle) throw new SriError('unavailable');
  let tokens: SriToken[];
  try {
    tokens = await Promise.all(SRI_ALGORITHMS.map(async algorithm => {
      const digest = await crypto.subtle.digest(`SHA-${algorithm.slice(3)}`, bytes);
      const base64 = btoa(String.fromCharCode(...new Uint8Array(digest)));
      return { algorithm, integrity: `${algorithm}-${base64}` };
    }));
  } catch { throw new SriError('unavailable'); }
  return { bytes: bytes.byteLength, tokens, verification: verifySri(tokens, expected) };
}
