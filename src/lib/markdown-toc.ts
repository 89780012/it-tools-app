import { decodeHTMLStrict } from 'entities'
import { Marked, type Token, type Tokens } from 'marked'

export const markdownTocLimits = { source: 50_000, headings: 300 }
export const headingLevels = [1, 2, 3, 4, 5, 6] as const
export type HeadingLevel = typeof headingLevels[number]

const parser = new Marked({ gfm: true })
const headingLimitReached = new Error('heading limit')

function headingText(tokens: Token[]): string {
  return tokens.map(token => {
    switch (token.type) {
      case 'html':
      case 'image': return ''
      case 'br': return ' '
      case 'escape':
      case 'codespan': return token.text
      case 'text':
        if (token.tokens) return headingText(token.tokens)
        return token.escaped ? token.text : decodeHTMLStrict(token.text)
      default: return 'tokens' in token && token.tokens ? headingText(token.tokens) : ''
    }
  }).join('')
}

type TocError = 'required' | 'sourceLimit' | 'levelRange' | 'headingLimit' | 'noHeadings' | 'parse'

function failure(error: TocError) {
  return { ok: false as const, error }
}

export function generateMarkdownToc(source: string, from: HeadingLevel, to: HeadingLevel) {
  if (source.length > markdownTocLimits.source) return failure('sourceLimit')
  if (!source.trim()) return failure('required')
  if (from > to) return failure('levelRange')

  const used = new Set<string>()
  const suffixes = new Map<string, number>()
  const levels: number[] = []
  const lines: string[] = []
  let headingCount = 0
  try {
    parser.walkTokens(parser.lexer(source), token => {
      if (token.type !== 'heading') return
      if (++headingCount > markdownTocLimits.headings) throw headingLimitReached
      const { depth, tokens } = token as Tokens.Heading
      const label = headingText(tokens).trim().replace(/\s/gu, ' ')
      const base = label.toLowerCase().replace(/\p{Variation_Selector}/gu, '')
        .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-')
      if (!base) return

      // Reserve anchors before filtering so the suffixes follow the original document.
      let slug = base
      let suffix = suffixes.get(base) ?? 1
      while (used.has(slug)) slug = `${base}-${suffix++}`
      suffixes.set(base, suffix)
      used.add(slug)
      if (depth < from || depth > to) return

      // Each shallower or equal heading ends the previous branch of the list.
      while (levels.length && levels[levels.length - 1] >= depth) levels.pop()
      const indent = '  '.repeat(levels.length)
      levels.push(depth)
      const linkLabel = label.replace(/[\\\[\]*_`<>~&]/g, '\\$&')
      lines.push(`${indent}- [${linkLabel}](#${slug})`)
    })
  } catch (error) {
    return failure(error === headingLimitReached ? 'headingLimit' : 'parse')
  }

  if (!lines.length) return failure('noHeadings')
  return { ok: true as const, entries: lines.length, markdown: `${lines.join('\n')}\n` }
}
