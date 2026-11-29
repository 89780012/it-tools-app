export type SqlDialect = 'postgres' | 'mysql' | 'sqlite' | 'sqlserver'
export interface SqlInOptions {
  type: 'text' | 'number'
  dialect: SqlDialect
  trim: boolean
  skipEmpty: boolean
  deduplicate: boolean
}
export const defaultSqlInOptions: SqlInOptions = {
  type: 'text', dialect: 'postgres', trim: true, skipEmpty: true, deduplicate: false,
}
export class SqlInError extends Error {
  constructor(public code: 'empty' | 'limit' | 'lines' | 'number' | 'character', public line = 0) {
    super(code)
  }
}

// Never parse numbers through Number: long identifiers and decimal precision must survive.
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
const invalidText = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

function quote(value: string, dialect: SqlDialect): string {
  // MySQL hex avoids dependence on NO_BACKSLASH_ESCAPES and connection string escaping.
  if (dialect === 'mysql') {
    const hex = Array.from(new TextEncoder().encode(value), byte => byte.toString(16).padStart(2, '0')).join('')
    return `CONVERT(X'${hex}' USING utf8mb4)`
  }
  const escaped = value.replaceAll("'", "''")
  if (dialect === 'postgres' && value.includes('\\')) return `E'${escaped.replaceAll('\\', '\\\\')}'`
  return `${dialect === 'sqlserver' ? 'N' : ''}'${escaped}'`
}

export function buildSqlInList(input: string, options: SqlInOptions = defaultSqlInOptions) {
  if (input.length > 200_000) throw new SqlInError('limit')
  if (!input) throw new SqlInError('empty')
  const lines = input.split(/\r\n|[\r\n]/)
  if (lines.length > 10_000) throw new SqlInError('lines')
  const values: string[] = [], seen = new Set<string>()
  let skipped = 0, duplicates = 0
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (invalidText.test(raw)) throw new SqlInError('character', i + 1)
    const value = options.trim ? raw.trim() : raw
    if (value === '' && options.skipEmpty) { skipped++; continue }
    if (options.type === 'number' && !numeric.test(value)) throw new SqlInError('number', i + 1)
    if (options.deduplicate && seen.has(value)) { duplicates++; continue }
    seen.add(value)
    values.push(options.type === 'number' ? value : quote(value, options.dialect))
  }
  if (!values.length) throw new SqlInError('empty')
  return { sql: `IN (\n  ${values.join(',\n  ')}\n)`, count: values.length, skipped, duplicates }
}
