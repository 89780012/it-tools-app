export const graphqlTextLimit = 50_000

export const graphqlExample = `# Fields used on the product page
query ProductCard($id:ID!){product(id:$id){...CardFields}}
fragment CardFields on Product{id name price{amount currency}}`

type Position = { line: number; column: number }
type FormatResult =
  | { ok: true; value: string }
  | { ok: false; error: 'required' | 'textLimit' | 'unavailable' }
  | { ok: false; error: 'syntax'; position: Position }

export async function formatGraphql(source: string, indent: 2 | 4): Promise<FormatResult> {
  if (source.length > graphqlTextLimit) return { ok: false, error: 'textLimit' }
  if (!source.trim()) return { ok: false, error: 'required' }

  try {
    const [{ format }, { default: graphql }] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/graphql'),
    ])
    const value = await format(source.replace(/^\uFEFF/, ''), {
      parser: 'graphql', plugins: [graphql], tabWidth: indent,
    })
    return { ok: true, value }
  } catch (error) {
    if (error instanceof SyntaxError) {
      const position = (error as SyntaxError & { loc?: { start?: Position } }).loc?.start
      if (position) return { ok: false, error: 'syntax', position }
    }
    return { ok: false, error: 'unavailable' }
  }
}
