import { describe, expect, it } from 'vitest'
import { headingOutlineExample, headingOutlineLimits, inspectHeadingOutline } from '../html-heading-outline'

function reportFor(html: string) {
  const result = inspectHeadingOutline(html)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('inspectHeadingOutline', () => {
  it('retains document order and flags jumps down and empty text without flagging a return to H2', () => {
    expect(reportFor(headingOutlineExample)).toEqual({
      counts: { total: 5, h1: 1, flagged: 2 },
      headings: [
        { level: 1, id: 'guide', text: 'Release guide', issues: [] },
        { level: 2, id: 'prepare', text: 'Prepare your changes', issues: [] },
        { level: 4, id: 'checks', text: 'Run the checks', issues: [{ code: 'skippedLevel', previousLevel: 2 }] },
        { level: 2, id: 'publish', text: 'Publish the release', issues: [] },
        { level: 3, id: null, text: '', issues: [{ code: 'emptyText' }] },
      ],
    })
  })

  it('flags a first heading below H1 and counts headings with multiple issues once', () => {
    const report = reportFor('<h3></h3><h6>Deep</h6><h1>First title</h1><h1>Second title</h1>')
    expect(report.counts).toEqual({ total: 4, h1: 2, flagged: 2 })
    expect(report.headings.map(heading => heading.issues)).toEqual([
      [{ code: 'startsBelowH1' }, { code: 'emptyText' }],
      [{ code: 'skippedLevel', previousLevel: 3 }],
      [], [],
    ])
  })

  it('reads native headings from a full page and normalizes text and image alternatives', () => {
    const html = `<!doctype html><html><head><title>Tab title</title></head><body>
      <!-- <h1>comment</h1> -->
      <div role="heading" aria-level="1">ARIA heading</div>
      <template><h1>Template heading</h1></template>
      <svg><title>Graphic title</title></svg>
      <H1 id="A&amp;B"> Inter<strong>face</strong><br> &amp; <img alt="Logo &amp; icon" src="/example.png"> <script>ignored</script><style>ignored</style> </H1>
      <h2><img alt="" aria-label="visual title"></h2>
      </body></html>`
    expect(reportFor(html)).toEqual({
      counts: { total: 2, h1: 1, flagged: 1 },
      headings: [
        { level: 1, id: 'A&B', text: 'Interface & Logo & icon', issues: [] },
        { level: 2, id: null, text: '', issues: [{ code: 'emptyText' }] },
      ],
    })
  })

  it('treats markup without headings as a valid empty report and lets the HTML parser close open headings', () => {
    expect(reportFor('<p>Paragraph</p>')).toEqual({ counts: { total: 0, h1: 0, flagged: 0 }, headings: [] })
    expect(reportFor('<h1>First<h2>Next').headings.map(({ text }) => text)).toEqual(['First', 'Next'])
  })

  it('rejects whitespace and enforces inclusive input and heading limits', () => {
    const { characters, headings } = headingOutlineLimits
    const maximum = '😀'.repeat(characters / 2)
    expect(inspectHeadingOutline(' \r\n\t ')).toEqual({ ok: false, error: 'empty' })
    expect(reportFor(maximum).counts.total).toBe(0)
    expect(inspectHeadingOutline(`${maximum}x`)).toEqual({ ok: false, error: 'tooLong' })
    const list = '<h1>Heading</h1>'.repeat(headings)
    expect(reportFor(list).counts.h1).toBe(headings)
    expect(inspectHeadingOutline(`${list}<h2>Extra</h2>`)).toEqual({ ok: false, error: 'tooManyHeadings' })
  })
})
