export const ULID_MAX_INPUT = 10000
export const ULID_MAX_LINES = 100
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export class UlidError extends Error {
  constructor(public code: 'length' | 'lines' | 'empty' | 'format' | 'overflow', public line = 0) {
    super(code)
    this.name = 'UlidError'
  }
}

export interface UlidRecord {
  line: number
  ulid: string
  timestampMs: string
  utc: string
  randomnessHex: string
  hex: string
}

/** Strict ULID alphabet: no Crockford aliases, separators or check symbols. */
export function inspectUlids(input: string): UlidRecord[] {
  if (input.length > ULID_MAX_INPUT) throw new UlidError('length')
  const lines = input.split(/\r\n|\n|\r/)
  if (lines.length > ULID_MAX_LINES) throw new UlidError('lines')
  const records: UlidRecord[] = []
  lines.forEach((raw, index) => {
    const value = raw.replace(/^[ \t]+|[ \t]+$/g, '')
    if (!value) return
    const line = index + 1
    if (!/^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{26}$/i.test(value)) throw new UlidError('format', line)
    const ulid = value.toUpperCase()
    if (ulid[0] > '7') throw new UlidError('overflow', line)
    let bits = 0n
    for (const char of ulid) bits = (bits << 5n) | BigInt(alphabet.indexOf(char))
    const timestamp = bits >> 80n
    const hex = bits.toString(16).padStart(32, '0').toUpperCase()
    records.push({ line, ulid, timestampMs: timestamp.toString(), utc: new Date(Number(timestamp)).toISOString(), randomnessHex: hex.slice(12), hex })
  })
  if (!records.length) throw new UlidError('empty')
  return records
}
