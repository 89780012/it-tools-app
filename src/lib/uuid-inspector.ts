export type UuidVariant = 'ncs' | 'rfc' | 'microsoft' | 'reserved';
export class UuidError extends Error {
  constructor(public code: 'limit' | 'empty' | 'format') { super(code); }
}
export type UuidInfo = {
  canonical: string;
  compact: string;
  urn: string;
  kind: 'standard' | 'nil' | 'max';
  variant: UuidVariant;
  version: number;
  timestamp?: { iso: string; unixMilliseconds: string; ticks?: string };
  clockSequence?: number;
  node?: string;
};
export const UUID_EXAMPLE = '1ec9414c-232a-6b00-b3c8-9f6bdeced846';

/** Inspect the network-order UUID string (not a Windows GUID byte buffer).
 * Structural validity does not establish uniqueness or provenance. */
export function inspectUuid(source: string): UuidInfo {
  if (source.length > 200) throw new UuidError('limit');
  let value = source.trim();
  if (!value) throw new UuidError('empty');
  // Accept each wrapper separately; reject combinations and partial wrappers.
  if (/^urn:uuid:/i.test(value)) {
    value = value.slice(9);
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) throw new UuidError('format');
  } else if (value.startsWith('{') && value.endsWith('}')) {
    value = value.slice(1, -1);
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) throw new UuidError('format');
  }
  if (!/^(?:[\da-f]{32}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(value)) throw new UuidError('format');
  const compact = value.replaceAll('-', '').toLowerCase();
  const canonical = `${compact.slice(0, 8)}-${compact.slice(8, 12)}-${compact.slice(12, 16)}-${compact.slice(16, 20)}-${compact.slice(20)}`;
  const nibble = parseInt(compact[16], 16);
  const variant: UuidVariant = nibble < 8 ? 'ncs' : nibble < 12 ? 'rfc' : nibble < 14 ? 'microsoft' : 'reserved';
  const version = parseInt(compact[12], 16);
  const kind = /^0{32}$/.test(compact) ? 'nil' : /^f{32}$/.test(compact) ? 'max' : 'standard';
  const result: UuidInfo = { canonical, compact, urn: `urn:uuid:${canonical}`, kind, variant, version };
  if (kind !== 'standard' || variant !== 'rfc') return result;
  if (version === 1 || version === 6) {
    const timeHex = version === 1
      ? compact.slice(13, 16) + compact.slice(8, 12) + compact.slice(0, 8)
      : compact.slice(0, 12) + compact.slice(13, 16);
    const ticks = BigInt(`0x${timeHex}`);
    const unixMilliseconds = ticks / 10000n - 12219292800000n;
    const iso = new Date(Number(unixMilliseconds)).toISOString().replace(/\.\d{3}Z$/, `.${(ticks % 10000000n).toString().padStart(7, '0')}Z`);
    result.timestamp = { iso, unixMilliseconds: unixMilliseconds.toString(), ticks: ticks.toString() };
    result.clockSequence = parseInt(compact.slice(16, 20), 16) & 0x3fff;
    result.node = compact.slice(20).match(/../g)!.join(':');
  } else if (version === 7) {
    const ms = BigInt(`0x${compact.slice(0, 12)}`);
    result.timestamp = { iso: new Date(Number(ms)).toISOString(), unixMilliseconds: ms.toString() };
  }
  return result;
}
