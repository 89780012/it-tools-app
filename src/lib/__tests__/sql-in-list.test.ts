import { describe, expect, it } from 'vitest'
import { buildSqlInList, defaultSqlInOptions, SqlInError, type SqlInOptions } from '../sql-in-list'

const build = (input: string, patch: Partial<SqlInOptions> = {}) => buildSqlInList(input, { ...defaultSqlInOptions, ...patch })
function fails(input: string, code: string, line = 0, patch: Partial<SqlInOptions> = {}) {
  try { build(input, patch); throw new Error('Expected rejection') }
  catch (caught) { expect(caught).toBeInstanceOf(SqlInError); expect(caught).toMatchObject({ code, line }) }
}

describe('SQL IN list generation', () => {
  it('quotes punctuation, apostrophes, literal NULL and injection-like data as text', () => {
    expect(build("O'Brien\na,b\nNULL\nx'); DROP TABLE users; --").sql)
      .toBe("IN (\n  'O''Brien',\n  'a,b',\n  'NULL',\n  'x''); DROP TABLE users; --'\n)")
  })
  it.each(['\n', '\r', '\r\n'])('handles line separators %j without silently splitting commas', separator => {
    expect(build(['one,two', 'three'].join(separator))).toEqual({ sql: "IN (\n  'one,two',\n  'three'\n)", count: 2, skipped: 0, duplicates: 0 })
  })
  it('trims, skips and deduplicates in the documented order while preserving first occurrence', () => {
    expect(build(' b \n\n a\nb\na \n', { deduplicate: true }))
      .toEqual({ sql: "IN (\n  'b',\n  'a'\n)", count: 2, skipped: 2, duplicates: 2 })
  })
  it('retains whitespace, empty text and duplicates when requested', () => {
    expect(build(' a \n\na \n', { trim: false, skipEmpty: false }).sql)
      .toBe("IN (\n  ' a ',\n  '',\n  'a ',\n  ''\n)")
    expect(build('a\na').count).toBe(2)
    expect(build(' \n ', { trim: false, deduplicate: true })).toMatchObject({ count: 1, duplicates: 1, skipped: 0 })
  })
  it('emits empty strings instead of an invalid empty IN expression', () => {
    expect(build('\n', { skipEmpty: false })).toMatchObject({ count: 2, sql: "IN (\n  '',\n  ''\n)" })
    fails('', 'empty', 0, { skipEmpty: false })
    fails('\n \t\n', 'empty')
  })
  it.each([
    ['postgres', "IN (\n  E'C:\\\\O''Brien'\n)"],
    ['sqlite', "IN (\n  'C:\\O''Brien'\n)"],
    ['sqlserver', "IN (\n  N'C:\\O''Brien'\n)"],
    ['mysql', "IN (\n  CONVERT(X'433a5c4f27427269656e' USING utf8mb4)\n)"],
  ] as const)('uses explicit, dialect-safe backslash handling for %s', (dialect, sql) => {
    expect(build("C:\\O'Brien", { dialect }).sql).toBe(sql)
  })
  it('preserves Unicode and uses known UTF-8 bytes for MySQL', () => {
    expect(build('用户🌍', { dialect: 'mysql' }).sql).toBe("IN (\n  CONVERT(X'e794a8e688b7f09f8c8d' USING utf8mb4)\n)")
    expect(build('用户🌍', { dialect: 'sqlserver' }).sql).toBe("IN (\n  N'用户🌍'\n)")
    expect(build('e\u0301\né', { deduplicate: true }).count).toBe(2)
  })
  it('retains exact numeric spelling, large integers, precision, signs and exponents', () => {
    const input = '9007199254740993\n-0\n+001\n1.000000000000000000001\n.5\n1.\n-1.25e+200\n1e999999'
    expect(build(input, { type: 'number' }).sql).toBe(`IN (\n  ${input.replaceAll('\n', ',\n  ')}\n)`)
    expect(build('1\n1.0\n1\n+1', { type: 'number', deduplicate: true })).toMatchObject({ count: 3, duplicates: 1 })
  })
  it.each(['NULL', 'NaN', 'Infinity', '0x10', '1_000', '1,2', '1+2', '1); SELECT 1', '１２', '1e', 'e2', '.', '--1', '1 2', '1\t2'])('rejects nonnumeric syntax %j with its original line number', value => {
    fails(`\n1\n${value}`, 'number', 3, { type: 'number' })
  })
  it('does not silently trim numeric values if trimming is off', () => {
    fails(' 42 ', 'number', 1, { type: 'number', trim: false })
    fails('1\n', 'number', 2, { type: 'number', skipEmpty: false })
    expect(build('1\n', { type: 'number' }).skipped).toBe(1)
  })
  it.each(['\0', '\x01', '\v', '\f', '\x1f', '\x7f', '\ud800', '\udc00', '\ud800A', '\ud800\ud800\udc00'])('rejects unsupported characters before trimming %j', value => {
    fails(`ok\n${value}`, 'character', 2)
  })
  it('accepts tabs and paired Unicode supplementary characters', () => {
    expect(build('\t🌍\t', { trim: false }).sql).toBe("IN (\n  '\t🌍\t'\n)")
  })
  it('enforces physical line count, including skipped blanks, at exactly 10000', () => {
    expect(build(Array(10_000).fill('x').join('\n')).count).toBe(10_000)
    expect(build('x' + '\n'.repeat(9999)).skipped).toBe(9999)
    fails('x' + '\n'.repeat(10_000), 'lines')
    fails(Array(10_001).fill('x').join('\n'), 'lines', 0, { deduplicate: true })
  })
  it('checks the UTF-16 length before splitting or encoding and accepts the exact limit', () => {
    expect(build('x'.repeat(200_000)).count).toBe(1)
    fails('x'.repeat(200_001), 'limit')
    expect(build('🌍'.repeat(100_000), { dialect: 'mysql' }).count).toBe(1)
    fails('🌍'.repeat(100_001), 'limit')
  })
})
