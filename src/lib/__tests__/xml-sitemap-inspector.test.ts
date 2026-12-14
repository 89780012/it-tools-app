import { describe, expect, it } from 'vitest'
import { inspectSitemap, sitemapEntryLimit, sitemapExample, sitemapTextLimit } from '../xml-sitemap-inspector'

const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
const urlset = (entries: string) => `<urlset xmlns="${namespace}">${entries}</urlset>`
const url = (location: string) => `<url><loc>${location}</loc></url>`
const reportFor = (source: string) => {
  const result = inspectSitemap(source)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('inspectSitemap', () => {
  it('reports locations in order, decodes XML entities, and preserves lastmod text', () => {
    expect(reportFor(sitemapExample)).toEqual({
      kind: 'urlset',
      total: 4,
      counts: { valid: 2, missing: 0, multiple: 0, invalid: 1, duplicate: 1 },
      entries: [
        { index: 1, location: 'https://example.com/docs', lastModified: '2026-12-01', status: 'valid' },
        { index: 2, location: 'https://example.com/docs', lastModified: null, status: 'duplicate' },
        { index: 3, location: '/contact', lastModified: null, status: 'invalid' },
        { index: 4, location: 'https://example.com/products?a=1&b=2', lastModified: null, status: 'valid' },
      ],
    })
  })

  it('accepts a namespaced index and ignores nested and foreign-namespace locations', () => {
    const report = reportFor(`<s:sitemapindex xmlns:s="${namespace}" xmlns:x="urn:extension">
      <x:sitemap><s:loc>https://example.com/ignored.xml</s:loc></x:sitemap>
      <s:sitemap><s:loc><![CDATA[https://example.com/blog.xml]]></s:loc><x:loc>ignored</x:loc><s:lastmod>2026-12</s:lastmod></s:sitemap>
      <s:sitemap><x:extension><s:loc>https://example.com/nested.xml</s:loc></x:extension></s:sitemap>
    </s:sitemapindex>`)
    expect(report.kind).toBe('sitemapindex')
    expect(report.entries).toEqual([
      { index: 1, location: 'https://example.com/blog.xml', lastModified: '2026-12', status: 'valid' },
      { index: 2, location: null, lastModified: null, status: 'missing' },
    ])
  })

  it('distinguishes missing, multiple, nested and duplicate values without normalizing URL spelling', () => {
    const report = reportFor(urlset([
      '<url/>', url('  '), '<url><loc>https://example.com</loc><loc>https://other.example</loc></url>',
      '<url><loc>https://example.com/<embedded/></loc></url>', url('https://example.com'),
      url(' HTTPS://EXAMPLE.COM '), url(' https://example.com '), url('https://example.com/'),
    ].join('')))
    expect(report.entries.map(entry => entry.status)).toEqual([
      'missing', 'missing', 'multiple', 'invalid', 'valid', 'valid', 'duplicate', 'valid',
    ])
  })

  it.each([
    '/relative', '//example.com/path', 'ftp://example.com', 'https:///example.com', 'https://',
    'https://a:b@example.com', 'https://example.com/a b', 'https://example.com/%A',
    'https://example.com/a\\b', 'https://example.com:65536', 'https://example.com/&#x7f;',
  ])('reports an invalid URL for %s', location => {
    expect(reportFor(urlset(url(location))).entries[0].status).toBe('invalid')
  })

  it('enforces a location length below 2048 and preserves percent escapes', () => {
    const base = 'https://example.com/%20'
    const exact = base.padEnd(2047, 'a')
    const report = reportFor(urlset(url(exact) + url(exact + 'a')))
    expect(report.entries.map(entry => entry.status)).toEqual(['valid', 'invalid'])
    expect(report.entries[0].location).toBe(exact)
  })

  it.each([
    [' \n ', 'required'],
    ['<!DOCTYPE urlset SYSTEM "https://example.com/sitemap.dtd">' + urlset(''), 'doctype'],
    ['<!DOCTYPE urlset [<!ENTITY test "example">]>' + urlset(url('&test;')), 'doctype'],
    [urlset('<url><loc>https://example.com?a=1&b=2</loc></url>'), 'xml'],
    [urlset('<url>'), 'xml'],
    ['<urlset><url/></urlset>', 'root'],
    ['<feed xmlns="urn:example"/>', 'root'],
    [urlset('<wrapper><url/></wrapper>'), 'empty'],
  ])('returns a document-level error for malformed or unsupported input', (source, error) => {
    expect(inspectSitemap(source)).toEqual({ ok: false, error })
  })

  it('does not mistake a mention of DOCTYPE in a comment or CDATA for a declaration', () => {
    const document = '<!-- <!DOCTYPE here is a comment> -->' + urlset(
      '<url><loc>https://example.com/</loc><lastmod><![CDATA[<!DOCTYPE text>]]></lastmod></url>',
    )
    expect(reportFor(document).entries[0].lastModified).toBe('<!DOCTYPE text>')
  })

  it('accepts the configured boundaries and rejects one unit or entry above them', () => {
    const singleEntry = urlset(url('https://example.com'))
    expect(reportFor(singleEntry.padEnd(sitemapTextLimit, ' ')).total).toBe(1)
    expect(inspectSitemap(singleEntry.padEnd(sitemapTextLimit + 1, ' '))).toEqual({ ok: false, error: 'textLimit' })
    const repeated = '<url/>'.repeat(sitemapEntryLimit)
    expect(reportFor(urlset(repeated)).total).toBe(sitemapEntryLimit)
    expect(inspectSitemap(urlset(repeated + '<url/>'))).toEqual({ ok: false, error: 'entryLimit' })
  })
})
