import { decodeHTMLStrict } from 'entities'
import { Marked, type Token, type Tokens } from 'marked'

export const markdownLinkInputLimit = 100_000
export const markdownLinkEntryLimit = 500
export const markdownLinkReportLimit = 500_000
export const markdownLinkExample = `[Setup](./setup.md) and [API reference][api]

![Status badge](./status.svg "Build status")

> See [Setup](./setup.md#configure) and <https://example.com/releases>.

[api]: https://example.com/api "API docs"
`

interface MarkdownLinkEntry {
  kind: 'link' | 'image'
  label: string
  destination: string
  title: string | null
}

export interface MarkdownLinkReport {
  links: number
  images: number
  entries: MarkdownLinkEntry[]
}

const markdown = new Marked({ gfm: true })

function plainLabel(tokens: Token[]): string {
  return tokens.map(token => {
    switch (token.type) {
      case 'html': return ''
      case 'br': return '\n'
      case 'escape':
      case 'codespan': return token.text
      case 'text': return token.escaped ? token.text : decodeHTMLStrict(token.text)
      default: return 'tokens' in token && token.tokens ? plainLabel(token.tokens) : ''
    }
  }).join('')
}

type ExtractionError = 'required' | 'inputLimit' | 'reportLimit' | 'parse'

function failure(error: ExtractionError) {
  return { ok: false as const, error }
}

const reportLimit = new Error('reportLimit')

export function extractMarkdownLinks(source: string) {
  if (source.length > markdownLinkInputLimit) return failure('inputLimit')
  if (!source.trim()) return failure('required')

  const report: MarkdownLinkReport = { links: 0, images: 0, entries: [] }
  // Measure the expanded entry array. Many references can share a long destination or title.
  let entryArrayLength = 2
  try {
    markdown.walkTokens(markdown.lexer(source), token => {
      if (token.type !== 'link' && token.type !== 'image') return
      if (report.entries.length === markdownLinkEntryLimit) throw reportLimit

      const link = token as Tokens.Link | Tokens.Image
      const autolink = link.type === 'link' && link.autolink
      const entry: MarkdownLinkEntry = {
        kind: link.type,
        label: autolink ? link.text : plainLabel(link.tokens),
        destination: autolink ? link.href : decodeHTMLStrict(link.href),
        title: link.title == null ? null : decodeHTMLStrict(link.title),
      }
      entryArrayLength += JSON.stringify(entry).length + (report.entries.length ? 1 : 0)
      if (entryArrayLength > markdownLinkReportLimit) throw reportLimit
      report.entries.push(entry)
      if (entry.kind === 'link') report.links++
      else report.images++
    })
  } catch (error) {
    return failure(error === reportLimit ? 'reportLimit' : 'parse')
  }
  return { ok: true as const, report }
}
