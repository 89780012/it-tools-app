import { describe, expect, it } from 'vitest'
import { feedExample, feedLimits, inspectFeed } from '../feed-inspector'

describe('inspectFeed', () => {
  it('extracts RSS channel and item fields, preserving source order', () => {
    expect(inspectFeed(feedExample)).toMatchObject({ ok: true, report: {
      format: 'rss', title: 'Release Notes', link: 'https://example.com/updates',
      counts: { entries: 2, missingTitles: 0, missingLinks: 0, duplicateIds: 0 },
      entries: [
        { title: 'Export improvements', id: 'release-42', published: 'Tue, 15 Dec 2026 09:00:00 GMT', updated: null },
        { title: 'Faster import', id: 'release-41', published: 'Mon, 14 Dec 2026 09:00:00 GMT', updated: null },
      ],
    } })
  })

  it('uses Atom namespaced direct children and the first alternate link with an href', () => {
    const result = inspectFeed(`<a:feed xmlns:a="http://www.w3.org/2005/Atom" xmlns:x="urn:other" xml:base="https://example.org/">
      <x:title>Unrelated title</x:title><a:title>A &amp; B</a:title>
      <a:link rel="self" href="/feed.xml"/><a:link href=" /news "/>
      <x:entry/><a:entry>
        <a:title type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml">Article</div></a:title>
        <a:source><a:id>source-id</a:id></a:source><a:id> item-id </a:id>
        <a:link href="/attachment" rel="enclosure"/><a:link rel="alternate" href=" "/>
        <a:link rel="alternate" href="relative?x=1&amp;y=2"/><a:link href="/another"/>
        <a:published>2026-12-10T12:00:00Z</a:published><a:updated>2026-12-11T13:00:00+01:00</a:updated>
      </a:entry>
    </a:feed>`)
    expect(result).toEqual({ ok: true, report: {
      format: 'atom', title: 'A & B', link: '/news',
      counts: { entries: 1, missingTitles: 0, missingLinks: 0, duplicateIds: 0 },
      entries: [{ title: 'Article', id: 'item-id', link: 'relative?x=1&y=2',
        published: '2026-12-10T12:00:00Z', updated: '2026-12-11T13:00:00+01:00', duplicateId: false }],
    } })
  })

  it('flags each repeated nonempty ID and counts missing selected fields', () => {
    const result = inspectFeed(`<rss version="2.0" xmlns:media="urn:media"><channel><!-- <!DOCTYPE ignored> -->
      <item><guid>One</guid><title><![CDATA[A <b> & <!DOCTYPE example>]]></title><link>/first</link></item>
      <item><guid> One </guid><media:title>Extension</media:title><link> </link></item>
      <item><guid>one</guid><title>Third</title><link>/third</link></item>
      <item><guid>One</guid><title>Fourth</title><link>/fourth</link></item>
      <item/><item><guid> </guid></item>
    </channel></rss>`)
    expect(result).toMatchObject({ ok: true, report: {
      title: null, link: null, counts: { entries: 6, missingTitles: 3, missingLinks: 3, duplicateIds: 2 },
      entries: [
        { title: 'A <b> & <!DOCTYPE example>', id: 'One', duplicateId: false },
        { title: null, link: null, id: 'One', duplicateId: true },
        { id: 'one', duplicateId: false }, { id: 'One', duplicateId: true },
        { id: null, duplicateId: false }, { id: null, duplicateId: false },
      ],
    } })
  })

  it.each([
    [' \n', 'empty'],
    ['<rss version="2.0"><channel></rss>', 'xml'],
    ['<!DOCTYPE rss SYSTEM "https://example.org/rss.dtd"><rss version="2.0"><channel/></rss>', 'doctype'],
    ['<feed><entry/></feed>', 'format'],
    ['<rss version="0.91"><channel/></rss>', 'format'],
    ['<rss version="2.0"/>', 'channel'],
    ['<rss version="2.0"><channel/><channel/></rss>', 'channel'],
  ])('rejects invalid input %s', (source, error) => {
    expect(inspectFeed(source)).toEqual({ ok: false, error })
  })

  it('accepts an empty feed and enforces both inclusive limits', () => {
    const empty = '<rss version="2.0"><channel/></rss>'
    expect(inspectFeed(empty.padEnd(feedLimits.characters))).toMatchObject({ ok: true, report: {
      counts: { entries: 0, missingTitles: 0, missingLinks: 0, duplicateIds: 0 }, entries: [],
    } })
    expect(inspectFeed(empty.padEnd(feedLimits.characters + 1))).toEqual({ ok: false, error: 'tooLong' })
    const feed = (count: number) => `<feed xmlns="http://www.w3.org/2005/Atom">${'<entry/>'.repeat(count)}</feed>`
    expect(inspectFeed(feed(feedLimits.entries))).toMatchObject({ ok: true, report: {
      counts: { entries: feedLimits.entries },
    } })
    expect(inspectFeed(feed(feedLimits.entries + 1))).toEqual({ ok: false, error: 'tooMany' })
  })
})
