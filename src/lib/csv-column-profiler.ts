import { parseTable } from './table-data'

export const csvProfileTextLimit = 200_000
export const csvProfileRowLimit = 10_000
export const csvProfileExample = 'sku,region,stock\n001,North,12\n002,South,0\n003,North,\n004,North,8\n005," ",8'

export type CsvProfileDelimiter = ',' | ';' | '\t'
const profileErrors = { invalid: 'syntax', columns: 'shape', tooLarge: 'tableLimit' } as const
type ProfileError = 'required' | 'textLimit' | typeof profileErrors[keyof typeof profileErrors]

function failure(error: ProfileError) {
  return { ok: false as const, error }
}

export function profileCsv(source: string, delimiter: CsvProfileDelimiter) {
  if (source.length > csvProfileTextLimit) return failure('textLimit')
  if (!source.trim()) return failure('required')

  let table: ReturnType<typeof parseTable>
  try {
    table = parseTable(source, delimiter)
  } catch (error) {
    if (error instanceof Error && Object.hasOwn(profileErrors, error.message)) {
      return failure(profileErrors[error.message as keyof typeof profileErrors])
    }
    throw error
  }
  const rowCount = table.rows.length
  if (rowCount > csvProfileRowLimit) return failure('tableLimit')

  const columns = table.columns.map((name, index) => {
    const frequencies = new Map<string, number>()
    let filled = 0
    for (const row of table.rows) {
      const value = row[index]
      if (value.trim() === '') continue
      filled++
      frequencies.set(value, (frequencies.get(value) ?? 0) + 1)
    }
    // Map insertion order and stable sort place ties in source order.
    const topValues = [...frequencies].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([value, count]) => ({ value, count }))
    return {
      name,
      filled,
      blank: rowCount - filled,
      distinct: frequencies.size,
      repeats: filled - frequencies.size,
      topValues,
    }
  })

  return { ok: true as const, report: { delimiter, rowCount, columns } }
}
