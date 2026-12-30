import { parseLocalXml } from './local-xml'

export const feedLimits = { characters: 250_000, entries: 200 }

export const feedExample = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Release Notes</title>
    <link>https://example.com/updates</link>
    <description>Product updates and fixes</description>
    <item>
      <title>Export improvements</title>
      <link>https://example.com/updates/export</link>
      <guid isPermaLink="false">release-42</guid>
      <pubDate>Tue, 15 Dec 2026 09:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Faster import</title>
      <link>https://example.com/updates/import</link>
      <guid isPermaLink="false">release-41</guid>
      <pubDate>Mon, 14 Dec 2026 09:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`

const atomNamespace = 'http://www.w3.org/2005/Atom'

type FeedFormat = 'rss' | 'atom'
type FeedError = 'empty' | 'tooLong' | 'doctype' | 'xml' | 'format' | 'channel' | 'tooMany'

interface FeedEntry {
  title: string | null
  link: string | null
  id: string | null
  published: string | null
  updated: string | null
  duplicateId: boolean
}

export interface FeedReport {
  format: FeedFormat
  title: string | null
  link: string | null
  counts: { entries: number; missingTitles: number; missingLinks: number; duplicateIds: number }
  entries: FeedEntry[]
}

type FeedResult = { ok: true; report: FeedReport } | { ok: false; error: FeedError }

function children(element: Element, name: string) {
  return Array.from(element.children).filter(child =>
    child.namespaceURI === element.namespaceURI && child.localName === name,
  )
}

function field(element: Element, name: string) {
  return children(element, name)[0]?.textContent?.trim() || null
}

function atomLink(element: Element) {
  for (const link of children(element, 'link')) {
    const relation = link.getAttribute('rel')
    const href = link.getAttribute('href')?.trim()
    if (href && (relation === null || relation === 'alternate')) return href
  }
  return null
}

export function inspectFeed(source: string): FeedResult {
  if (source.length > feedLimits.characters) return { ok: false, error: 'tooLong' }
  if (!source.trim()) return { ok: false, error: 'empty' }
  const parsed = parseLocalXml(source)
  if ('error' in parsed) return { ok: false, error: parsed.error }

  const { root } = parsed
  let format: FeedFormat
  let feed: Element
  if (root.localName === 'rss' && root.namespaceURI === null && root.getAttribute('version') === '2.0') {
    const channels = children(root, 'channel')
    if (channels.length !== 1) return { ok: false, error: 'channel' }
    format = 'rss'
    feed = channels[0]
  } else if (root.localName === 'feed' && root.namespaceURI === atomNamespace) {
    format = 'atom'
    feed = root
  } else {
    return { ok: false, error: 'format' }
  }

  const isAtom = format === 'atom'
  const elements = children(feed, isAtom ? 'entry' : 'item')
  if (elements.length > feedLimits.entries) return { ok: false, error: 'tooMany' }

  const link = isAtom ? atomLink : (element: Element) => field(element, 'link')
  const idName = isAtom ? 'id' : 'guid'
  const publishedName = isAtom ? 'published' : 'pubDate'
  const counts = { entries: elements.length, missingTitles: 0, missingLinks: 0, duplicateIds: 0 }
  const seenIds = new Set<string>()
  const entries = elements.map(element => {
    const itemId = field(element, idName)
    const title = field(element, 'title')
    const itemLink = link(element)
    const duplicateId = itemId !== null && seenIds.has(itemId)
    if (itemId !== null) seenIds.add(itemId)
    if (duplicateId) counts.duplicateIds++
    if (!title) counts.missingTitles++
    if (!itemLink) counts.missingLinks++
    return {
      title, link: itemLink, id: itemId,
      published: field(element, publishedName),
      updated: isAtom ? field(element, 'updated') : null,
      duplicateId,
    }
  })

  return { ok: true, report: { format, title: field(feed, 'title'), link: link(feed), counts, entries } }
}
