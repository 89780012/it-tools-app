import { describe, expect, it } from 'vitest'
import {
  extractMarkdownLinks, markdownLinkEntryLimit, markdownLinkExample, markdownLinkInputLimit,
  markdownLinkReportLimit,
} from '@/lib/markdown-link-extractor'

function reportFor(source: string) {
  const result = extractMarkdownLinks(source)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('extractMarkdownLinks', () => {
  it('lists links and images in source order and resolves used reference definitions', () => {
    const report = reportFor(markdownLinkExample)
    expect(report).toEqual({
      links: 4,
      images: 1,
      entries: [
        { kind: 'link', label: 'Setup', destination: './setup.md', title: null },
        { kind: 'link', label: 'API reference', destination: 'https://example.com/api', title: 'API docs' },
        { kind: 'image', label: 'Status badge', destination: './status.svg', title: 'Build status' },
        { kind: 'link', label: 'Setup', destination: './setup.md#configure', title: null },
        { kind: 'link', label: 'https://example.com/releases', destination: 'https://example.com/releases', title: null },
      ],
    })
  })

  it('walks lists, tables and linked images and preserves duplicate occurrences', () => {
    const source = '[![blue **logo**][ LOGO ]](./index)\n\n' +
      '- [first][same]\n  - [same][]\n\n' +
      '| [top](#top) | Header |\n| --- | --- |\n| [body](#body) | [same] |\n\n' +
      '[logo]: /img.svg\n[same]: #same\n[unused]: /unused'
    const report = reportFor(source)
    expect(report.links).toBe(6)
    expect(report.images).toBe(1)
    expect(report.entries.map(({ kind, label, destination }) => [kind, label, destination])).toEqual([
      ['link', 'blue logo', './index'], ['image', 'blue logo', '/img.svg'],
      ['link', 'first', '#same'], ['link', 'same', '#same'],
      ['link', 'top', '#top'], ['link', 'body', '#body'], ['link', 'same', '#same'],
    ])
  })

  it('keeps destinations textual and applies Markdown escapes and character references', () => {
    const report = reportFor('[**A &amp; B** \\&amp; `&amp;` <i>✓</i>](./a\\(b\\)?q=%25&amp;r=v "A &amp; B")\n\n' +
      '<https://example.test/?a=1&amp;b=2> www.example.test mail@example.test [empty]() [scheme](javascript:alert%281%29)')
    expect(report.entries[0]).toEqual({
      kind: 'link', label: 'A & B &amp; &amp; ✓', destination: './a(b)?q=%25&r=v', title: 'A & B',
    })
    expect(report.entries.slice(1).map(entry => entry.destination)).toEqual([
      'https://example.test/?a=1&amp;b=2', 'http://www.example.test', 'mailto:mail@example.test', '', 'javascript:alert%281%29',
    ])
  })

  it('skips raw HTML attributes, code, unused definitions and incomplete references', () => {
    const source = '<div>\n<a href="https://example.test">HTML</a>\n</div>\n\n' +
      '    [indented](/skip)\n\n```md\n[fenced](/skip)\n```\n\n' +
      '`[inline](/skip)` <img src="x.png"> [unknown][target] [incomplete](\n\n[unused]: /unused'
    expect(reportFor(source)).toEqual({ links: 0, images: 0, entries: [] })
  })

  it('distinguishes blank input from valid Markdown with no links and counts UTF-16 input units', () => {
    expect(extractMarkdownLinks('\r\n \t\uFEFF')).toEqual({ ok: false, error: 'required' })
    const atLimit = '😀'.repeat(markdownLinkInputLimit / 2)
    expect(reportFor(atLimit).entries).toHaveLength(0)
    expect(extractMarkdownLinks(`${atLimit}a`)).toEqual({ ok: false, error: 'inputLimit' })
  })

  it('caps occurrences and expanded JSON, including repeated references with long titles', () => {
    const link = '[a](#a) '
    expect(reportFor(link.repeat(markdownLinkEntryLimit)).entries).toHaveLength(markdownLinkEntryLimit)
    expect(extractMarkdownLinks(link.repeat(markdownLinkEntryLimit + 1))).toEqual({ ok: false, error: 'reportLimit' })

    const title = 'x'.repeat(10_000)
    const entry = { kind: 'link', label: 'a', destination: '/', title }
    const count = Math.floor((markdownLinkReportLimit - 1) / (JSON.stringify(entry).length + 1))
    const shared = (times: number) => `${'[a][t] '.repeat(times)}\n\n[t]: / "${title}"`
    expect(reportFor(shared(count)).entries).toHaveLength(count)
    expect(extractMarkdownLinks(shared(count + 1))).toEqual({ ok: false, error: 'reportLimit' })
  })
})
