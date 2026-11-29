export type CharacterKind = 'letter' | 'mark' | 'number' | 'punctuation' | 'symbol' | 'separator' | 'control' | 'format' | 'other'
export type UnicodeErrorCode = 'required' | 'limit' | 'surrogate'
export class UnicodeInspectionError extends Error {
  constructor(public code: UnicodeErrorCode) { super(code) }
}
export interface InspectedCharacter {
  index: number
  offset: number
  display: string
  codePoint: string
  decimal: number
  utf8: string
  utf16: string
  kind: CharacterKind
}
const categories: [CharacterKind, RegExp][] = [
  ['letter', /\p{L}/u], ['mark', /\p{M}/u], ['number', /\p{N}/u],
  ['punctuation', /\p{P}/u], ['symbol', /\p{S}/u], ['separator', /\p{Z}/u],
  ['control', /\p{Cc}/u], ['format', /\p{Cf}/u],
]
const hex = (value: number, length: number) => value.toString(16).toUpperCase().padStart(length, '0')
export function inspectUnicode(input: string) {
  if (!input.length) throw new UnicodeInspectionError('required')
  // Bound work before allocating rows. Each scalar occupies at most two units.
  if (input.length > 4000) throw new UnicodeInspectionError('limit')
  const rows: InspectedCharacter[] = []
  const encoder = new TextEncoder()
  let offset = 0, bytes = 0
  for (const character of input) {
    if (rows.length === 2000) throw new UnicodeInspectionError('limit')
    const scalar = character.codePointAt(0)!
    if (scalar >= 0xD800 && scalar <= 0xDFFF) throw new UnicodeInspectionError('surrogate')
    const kind = categories.find(([, pattern]) => pattern.test(character))?.[0] ?? 'other'
    const encoded = encoder.encode(character)
    // Escape invisible/combining characters and anything default-ignorable so
    // bidi controls, variation selectors and terminal controls cannot affect UI/export.
    const escaped = ['mark', 'separator', 'control', 'format', 'other'].includes(kind) || /\p{Default_Ignorable_Code_Point}/u.test(character)
    rows.push({
      index: rows.length + 1, offset,
      display: escaped ? `\\u{${hex(scalar, 4)}}` : character,
      codePoint: `U+${hex(scalar, 4)}`, decimal: scalar,
      utf8: Array.from(encoded, value => hex(value, 2)).join(' '),
      utf16: Array.from({ length: character.length }, (_, i) => hex(character.charCodeAt(i), 4)).join(' '),
      kind,
    })
    offset += character.length
    bytes += encoded.length
  }
  return { rows, codePoints: rows.length, codeUnits: input.length, bytes }
}
export const unicodeColumns = ['index', 'offset', 'display', 'codePoint', 'decimal', 'utf8', 'utf16', 'kind'] as const
export function unicodeReport(result: ReturnType<typeof inspectUnicode>, t: (key: string) => string) {
  return [unicodeColumns.map(key => t(`columns.${key}`)).join('\t'), ...result.rows.map(row =>
    unicodeColumns.map(key => key === 'kind' ? t(`kinds.${row.kind}`) : String(row[key])).join('\t'),
  )].join('\n')
}
