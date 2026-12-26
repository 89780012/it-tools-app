export const htmlLimit = 50_000
export const selectorLimit = 512
export const matchDetailLimit = 500

export const cssSelectorExample = {
  html: `<ul class="tasks">
  <li class="task">Write the documentation</li>
  <li class="task done">Review the layout</li>
  <li class="task" id="release">Prepare the release</li>
</ul>`,
  selector: '.tasks > .task:not(.done)',
}

interface SelectorMatch {
  tag: string
  id: string | null
  classes: string | null
  text: string
}

export interface SelectorReport {
  selector: string
  matchCount: number
  matches: SelectorMatch[]
}

type SelectorResult =
  | { ok: true; report: SelectorReport }
  | { ok: false; field: 'html'; code: 'htmlRequired' | 'htmlTooLong' }
  | { ok: false; field: 'selector'; code: 'selectorRequired' | 'selectorTooLong' | 'invalidSelector' }

function excerpt(value: string): string
function excerpt(value: string | null): string | null
function excerpt(value: string | null) {
  if (value === null || value.length <= 120) return value
  return `${value.slice(0, 120).replace(/[\uD800-\uDBFF]$/, '')}…`
}

export function testCssSelector(html: string, selector: string): SelectorResult {
  if (html.length > htmlLimit) return { ok: false, field: 'html', code: 'htmlTooLong' }
  if (!html.trim()) return { ok: false, field: 'html', code: 'htmlRequired' }
  if (selector.length > selectorLimit) return { ok: false, field: 'selector', code: 'selectorTooLong' }
  // Keep whitespace that is part of the selector, such as an escaped trailing space.
  if (/^[\t\n\f\r ]*$/.test(selector)) return { ok: false, field: 'selector', code: 'selectorRequired' }

  // Template contents stay inert. Never insert them into the active document.
  const template = document.createElement('template')
  template.innerHTML = html
  let elements: NodeListOf<Element>
  try {
    elements = template.content.querySelectorAll(selector)
  } catch {
    return { ok: false, field: 'selector', code: 'invalidSelector' }
  }

  const matches: SelectorMatch[] = []
  for (let index = 0; index < Math.min(elements.length, matchDetailLimit); index++) {
    const element = elements[index]
    matches.push({
      tag: element.localName,
      id: excerpt(element.getAttribute('id')),
      classes: excerpt(element.getAttribute('class')),
      text: excerpt((element.textContent ?? '').trim()),
    })
  }
  return { ok: true, report: { selector, matchCount: elements.length, matches } }
}
