import { parseLocalXml } from './local-xml'

export const sitemapTextLimit = 2_000_000
export const sitemapEntryLimit = 5_000
const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'

type SitemapKind = 'urlset' | 'sitemapindex'
type EntryStatus = 'valid' | 'missing' | 'multiple' | 'invalid' | 'duplicate'
type SitemapEntry = {
  index: number
  location: string | null
  lastModified: string | null
  status: EntryStatus
}
type SitemapReport = {
  kind: SitemapKind
  total: number
  counts: Record<EntryStatus, number>
  entries: SitemapEntry[]
}
type SitemapError = 'required' | 'textLimit' | 'doctype' | 'xml' | 'root' | 'empty' | 'entryLimit'
type Inspection = { ok: true; report: SitemapReport } | { ok: false; error: SitemapError }

function validLocation(location: string): boolean {
  if (location.length >= 2048 || !/^https?:\/\/[^/?#]/i.test(location) ||
      /[\s\\\u0000-\u001f\u007f]|%(?![0-9a-f]{2})/i.test(location)) return false
  try {
    const url = new URL(location)
    return !url.username && !url.password
  } catch {
    return false
  }
}

export function inspectSitemap(source: string): Inspection {
  if (source.length > sitemapTextLimit) return { ok: false, error: 'textLimit' }
  if (!source.trim()) return { ok: false, error: 'required' }
  const parsed = parseLocalXml(source)
  if ('error' in parsed) return { ok: false, error: parsed.error }
  const { root } = parsed
  const kind = root.localName
  if (root.namespaceURI !== namespace || (kind !== 'urlset' && kind !== 'sitemapindex')) {
    return { ok: false, error: 'root' }
  }

  const entryName = kind === 'urlset' ? 'url' : 'sitemap'
  const entries: SitemapEntry[] = []
  const counts = { valid: 0, missing: 0, multiple: 0, invalid: 0, duplicate: 0 }
  const seen = new Set<string>()
  for (const entry of root.children) {
    if (entry.namespaceURI !== namespace || entry.localName !== entryName) continue
    if (entries.length === sitemapEntryLimit) return { ok: false, error: 'entryLimit' }

    const locations: Element[] = []
    let lastModified: string | null = null
    for (const child of entry.children) {
      if (child.namespaceURI !== namespace) continue
      if (child.localName === 'loc') locations.push(child)
      if (child.localName === 'lastmod' && lastModified === null && !child.childElementCount) {
        lastModified = child.textContent?.trim() || null
      }
    }

    const [first] = locations
    const location = first?.textContent?.trim() || null
    let status: EntryStatus
    if (locations.length > 1) status = 'multiple'
    else if (!first) status = 'missing'
    else if (first.childElementCount) status = 'invalid'
    else if (!location) status = 'missing'
    else if (!validLocation(location)) status = 'invalid'
    else if (seen.has(location)) status = 'duplicate'
    else {
      status = 'valid'
      seen.add(location)
    }
    counts[status]++
    entries.push({ index: entries.length + 1, location, lastModified, status })
  }
  if (!entries.length) return { ok: false, error: 'empty' }
  return { ok: true, report: { kind, total: entries.length, counts, entries } }
}

export const sitemapExample = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="${namespace}">
  <url>
    <loc>https://example.com/docs</loc>
    <lastmod>2026-12-01</lastmod>
  </url>
  <url><loc>https://example.com/docs</loc></url>
  <url><loc>/contact</loc></url>
  <url><loc>https://example.com/products?a=1&amp;b=2</loc></url>
</urlset>`
