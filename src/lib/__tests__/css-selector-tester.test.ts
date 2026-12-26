import { describe, expect, it } from 'vitest'
import { cssSelectorExample, htmlLimit, matchDetailLimit, selectorLimit, testCssSelector } from '../css-selector-tester'

describe('testCssSelector', () => {
  it('finds filtered children and reports their attributes and text as data', () => {
    const { html, selector } = cssSelectorExample
    expect(testCssSelector(html, selector)).toEqual({
      ok: true,
      report: {
        selector, matchCount: 2,
        matches: [
          { tag: 'li', id: null, classes: 'task', text: 'Write the documentation' },
          { tag: 'li', id: 'release', classes: 'task', text: 'Prepare the release' },
        ],
      },
    })
  })

  it('deduplicates selector lists in document order and decodes text and attribute entities', () => {
    const html = '<section><p class="a">One &amp; two</p><p id="last" class="a&#x20;b">Last</p></section>'
    const selector = '#last, section\n.a'
    expect(testCssSelector(html, selector)).toEqual({
      ok: true,
      report: { selector, matchCount: 2, matches: [
        { tag: 'p', id: null, classes: 'a', text: 'One & two' },
        { tag: 'p', id: 'last', classes: 'a b', text: 'Last' },
      ] },
    })
  })

  it('uses the parsed tree, including implicit table elements and SVG names', () => {
    const html = '<table><tr><td>A</table><svg><linearGradient id="r" /></svg>'
    expect(testCssSelector(html, 'tbody td, svg > [id="r"]')).toMatchObject({
      ok: true, report: { matchCount: 2, matches: [{ tag: 'td', text: 'A' }, { tag: 'linearGradient', id: 'r' }] },
    })
  })

  it('reports a valid selector with zero matches', () => {
    expect(testCssSelector('<div class="a">', 'main .a')).toEqual({
      ok: true, report: { selector: 'main .a', matchCount: 0, matches: [] },
    })
  })

  it.each([
    [' \n ', '.a', 'html', 'htmlRequired'],
    ['<div>', '\t\n ', 'selector', 'selectorRequired'],
    ['<div>', 'div[', 'selector', 'invalidSelector'],
    ['<div>'.padEnd(htmlLimit + 1), 'div', 'html', 'htmlTooLong'],
    ['<div>', 'div'.padEnd(selectorLimit + 1), 'selector', 'selectorTooLong'],
  ])('returns a field error for invalid input (%#)', (html, selector, field, code) => {
    expect(testCssSelector(html, selector)).toEqual({ ok: false, field, code })
  })

  it('accepts both exact input limits', () => {
    expect(testCssSelector('<div>'.padEnd(htmlLimit), 'div'.padEnd(selectorLimit)))
      .toMatchObject({ ok: true, report: { matchCount: 1 } })
  })

  it('keeps the full count with bounded details and never cuts a surrogate pair in an excerpt', () => {
    const prefix = 'a'.repeat(119)
    const html = `<b id="${prefix}🙂" class="${prefix}🙂">${prefix}🙂</b>` + '<b></b>'.repeat(matchDetailLimit)
    const result = testCssSelector(html, 'b')
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error(result.code)
    expect(result.report.matchCount).toBe(matchDetailLimit + 1)
    expect(result.report.matches).toHaveLength(matchDetailLimit)
    expect(result.report.matches[0]).toEqual({ tag: 'b', id: `${prefix}…`, classes: `${prefix}…`, text: `${prefix}…` })
  })
})
