export const headingOutlineLimits = { characters: 100_000, headings: 250 }

export const headingOutlineExample = `<main>
  <h1 id="guide">Release guide</h1>
  <h2 id="prepare">Prepare your changes</h2>
  <h4 id="checks">Run the checks</h4>
  <h2 id="publish">Publish the release</h2>
  <h3>&nbsp;</h3>
</main>`

type HeadingIssue =
  | { code: 'startsBelowH1' | 'emptyText' }
  | { code: 'skippedLevel'; previousLevel: number }

export interface OutlineHeading {
  level: number
  id: string | null
  text: string
  issues: HeadingIssue[]
}

export interface HeadingOutline {
  counts: { total: number; h1: number; flagged: number }
  headings: OutlineHeading[]
}

type OutlineResult =
  | { ok: true; report: HeadingOutline }
  | { ok: false; error: 'empty' | 'tooLong' | 'tooManyHeadings' }

const htmlNamespace = 'http://www.w3.org/1999/xhtml'
const ignoredTextElements = new Set(['script', 'style', 'template', 'noscript'])

function headingText(heading: Element): string {
  const nodes = heading.ownerDocument.createTreeWalker(heading, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node => node.nodeType === Node.ELEMENT_NODE && ignoredTextElements.has((node as Element).localName)
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  })
  const text: string[] = []
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      text.push(node.nodeValue ?? '')
    } else if (node instanceof Element && node.namespaceURI === htmlNamespace) {
      if (node.localName === 'br') text.push(' ')
      if (node.localName === 'img') text.push(' ', node.getAttribute('alt') ?? '', ' ')
    }
  }
  return text.join('').replace(/\s+/g, ' ').trim()
}

export function inspectHeadingOutline(html: string): OutlineResult {
  if (html.length > headingOutlineLimits.characters) return { ok: false, error: 'tooLong' }
  if (!html.trim()) return { ok: false, error: 'empty' }

  // Keep the parsed markup inert and out of the active document.
  const template = document.createElement('template')
  template.innerHTML = html
  const elements = [...template.content.querySelectorAll('h1, h2, h3, h4, h5, h6')]
    .filter(element => element.namespaceURI === htmlNamespace)
  if (elements.length > headingOutlineLimits.headings) return { ok: false, error: 'tooManyHeadings' }

  const headings: OutlineHeading[] = []
  const counts = { total: elements.length, h1: 0, flagged: 0 }
  for (const element of elements) {
    const level = Number(element.localName[1])
    const previousLevel = headings.at(-1)?.level
    const text = headingText(element)
    const issues: HeadingIssue[] = []
    if (previousLevel === undefined && level > 1) issues.push({ code: 'startsBelowH1' })
    if (previousLevel !== undefined && level > previousLevel + 1) issues.push({ code: 'skippedLevel', previousLevel })
    if (!text) issues.push({ code: 'emptyText' })
    if (level === 1) counts.h1++
    if (issues.length > 0) counts.flagged++
    headings.push({ level, id: element.getAttribute('id'), text, issues })
  }
  return { ok: true, report: { counts, headings } }
}
