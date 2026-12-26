import { describe, expect, it } from 'vitest'
import { Marked, type Tokens } from 'marked'
import { generateMarkdownToc, markdownTocLimits } from '@/lib/markdown-toc'

describe('generateMarkdownToc', () => {
  it('recognizes ATX and Setext headings, keeps order and nests across skipped levels', () => {
    const source = [
      '# Guide', 'Setup\n-----', '#### Platforms ####', '### Options', '#### Flags',
      '```markdown\n## Example\n```', '    ## Code', '<h2>HTML</h2>', '## Deploy',
    ].join('\n\n')
    expect(generateMarkdownToc(source, 2, 4)).toEqual({
      ok: true,
      entries: 5,
      markdown: '- [Setup](#setup)\n  - [Platforms](#platforms)\n  - [Options](#options)\n    - [Flags](#flags)\n- [Deploy](#deploy)\n',
    })
  })

  it('allocates unique anchors in document order before filtering headings', () => {
    const source = '# Setup\n\n> ## Setup\n\n## Setup-1\n\n## SETUP\n\n## Setup-2'
    expect(generateMarkdownToc(source, 2, 2)).toEqual({
      ok: true,
      entries: 4,
      markdown: '- [Setup](#setup-1)\n- [Setup-1](#setup-1-1)\n- [SETUP](#setup-2)\n- [Setup-2](#setup-2-1)\n',
    })
  })

  it('uses inline heading text, keeps Unicode fragments readable and escapes labels as Markdown', () => {
    const source = '## **Déjà vu** &amp; [日本語](/page) `a_b` <i>ok</i> \\[x\\] ![icon](/image.png)\n\n' +
      '## ⚙️ تشغيل\n\n## ✨'
    const result = generateMarkdownToc(source, 2, 2)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error(result.error)
    expect(result.entries).toBe(2)
    const links: Tokens.Link[] = []
    const parser = new Marked()
    parser.walkTokens(parser.lexer(result.markdown), token => {
      if (token.type === 'link') links.push(token as Tokens.Link)
    })
    expect(links).toHaveLength(2)
    expect(links[0].href).toBe('#déjà-vu--日本語-a_b-ok-x')
    expect(links[1].href).toBe('#-تشغيل')
    const html = parser.parse(result.markdown)
    expect(html).toContain('Déjà vu &amp; 日本語 a_b ok [x]')
    expect(html).toContain(`href="#-${encodeURIComponent('تشغيل')}"`)
  })

  it('reports absent input, invalid level range and absent matching headings separately', () => {
    expect(generateMarkdownToc('\r\n \t', 2, 4)).toEqual({ ok: false, error: 'required' })
    expect(generateMarkdownToc('# Guide', 4, 2)).toEqual({ ok: false, error: 'levelRange' })
    expect(generateMarkdownToc('# Guide', 2, 4)).toEqual({ ok: false, error: 'noHeadings' })
    expect(generateMarkdownToc('## ✨', 1, 6)).toEqual({ ok: false, error: 'noHeadings' })
    expect(generateMarkdownToc('###### Appendix', 6, 6)).toMatchObject({ ok: true, entries: 1 })
  })

  it('accepts the exact source and heading limits and counts headings outside the range', () => {
    const atSourceLimit = '## A\n\n' + 'x'.repeat(markdownTocLimits.source - 6)
    expect(generateMarkdownToc(atSourceLimit, 2, 2)).toMatchObject({ ok: true, entries: 1 })
    expect(generateMarkdownToc(`${atSourceLimit}x`, 2, 2)).toEqual({ ok: false, error: 'sourceLimit' })
    const atHeadingLimit = '## A\n'.repeat(markdownTocLimits.headings)
    expect(generateMarkdownToc(atHeadingLimit, 2, 2)).toMatchObject({ ok: true, entries: markdownTocLimits.headings })
    expect(generateMarkdownToc(`${atHeadingLimit}# B`, 2, 2)).toEqual({ ok: false, error: 'headingLimit' })
  })
})
