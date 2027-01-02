import { defaultLocale, locales, type Locale } from '@/i18n/config'

export const productionUrl = 'https://www.toolkitpub.com'
const openGraphLocales: Record<Locale, string> = {
  zh: 'zh_CN', en: 'en_US', es: 'es_ES', de: 'de_DE', fr: 'fr_FR', it: 'it_IT',
  pt: 'pt_BR', ru: 'ru_RU', ja: 'ja_JP', ko: 'ko_KR', ar: 'ar_AR', hi: 'hi_IN',
}
const pageMetadataTools = new Set(['cron-expression-parser', 'firewall-cheatsheet', 'git-cheatsheet', 'ip-lookup', 'linux-log-helper', 'nginx-cheatsheet', 'time-converter'])
const socialPreviewTools = new Set([
  'jsonl-schema-generator', 'png-chunk-inspector', 'coordinate-format-converter',
  'wav-file-inspector', 'icalendar-event-generator', 'word-frequency-counter',
  'png-sprite-sheet-generator', 'geojson-bbox-calculator', 'web-mercator-tile-calculator',
  'encoded-polyline-converter', 'gpx-to-geojson', 'webp-animation-inspector',
  'time-zone-meeting-planner', 'png-to-ico', 'image-palette-extractor', 'wav-audio-trimmer',
  'dice-probability-calculator', 'png-dpi-editor', 'svg-viewbox-calculator',
  'spf-record-analyzer', 'voltage-divider-calculator',
  'resistor-color-code-calculator',
  'rc-time-constant-calculator',
  'xml-sitemap-inspector',
  'csv-column-profiler',
  'unit-price-comparator',
  'sla-availability-calculator',
  'break-even-calculator',
  'loan-amortization-calculator',
  'markup-margin-calculator',
  'exponential-backoff-calculator',
  'uri-template-expander',
  'bloom-filter-calculator',
  'git-patch-stats',
  'compound-interest-calculator',
  'markdown-link-extractor',
  'json-canonicalizer',
  'csv-diff',
  'hex-file-viewer',
  'graphql-formatter',
  'paper-sheet-layout-calculator',
  'running-pace-calculator',
  'robots-txt-tester',
  'gpx-track-statistics',
  'vcard-generator',
  'bounding-box-iou-calculator',
  'time-series-aggregator',
  'server-timing-analyzer',
  'http-access-log-analyzer',
  'fixed-width-to-csv',
  'pairwise-test-generator',
  'timesheet-calculator',
  'proportional-allocation-calculator',
  'markdown-toc-generator',
  'proportion-confidence-interval-calculator',
  'css-selector-tester',
  'html-table-to-csv',
  'bandwidth-delay-product-calculator',
  'xpath-tester',
  'electricity-cost-calculator',
  'unified-diff-applier',
  'token-bucket-simulator',
  'cors-response-checker',
  'polygon-area-calculator',
  'histogram-generator',
  'feed-inspector',
  'critical-path-calculator',
  'line-ending-converter',
  'json-redactor',
  'fiscal-year-calculator',
  'icalendar-recurrence-preview',
  'junit-report-viewer',
  'svg-path-length-calculator',
  'source-map-lookup',
  'png-pixel-diff',
  'html-heading-outline',
  'http-accept-negotiator',
])
export type HeadTag = { tag: 'meta' | 'link'; attrs: Record<string, string> }
export type SeoHead = { title: string; tags: HeadTag[] }

export function getSeoHead(locale: string, page: string, toolId: string | undefined, t: (key: string) => string, baseUrl = productionUrl): SeoHead {
  const tags: HeadTag[] = []
  const meta = (name: string, content: string, property = false) => tags.push({ tag: 'meta', attrs: { [property ? 'property' : 'name']: name, content } })
  const link = (rel: string, href: string, hreflang?: string) => tags.push({ tag: 'link', attrs: { rel, href, ...(hreflang ? { hreflang } : {}) } })
  const isTool = page === 'tools' && !!toolId
  const isChangelog = page === 'changelog'
  const isHome = !isTool && !isChangelog
  const hasSocialPreview = isHome || (isTool && socialPreviewTools.has(toolId))
  const pagePath = isTool ? `/tools/${toolId}` : isChangelog ? '/changelog' : ''
  const urlFor = (language: string, path: string, origin = productionUrl) =>
    `${origin.replace(/\/$/, '')}${language === defaultLocale ? '' : `/${language}`}${path}`
  const pageUrl = urlFor(locale, pagePath, isTool ? baseUrl : productionUrl)
  const homeTitle = t('homeSeo.title')
  const homeDescription = t('homeSeo.description')
  const namespace = isTool ? `tools.${toolId}.meta` : isChangelog ? 'changelog.meta' : 'homeSeo'
  const rawTitle = t(`${namespace}.title`)
  const title = isHome ? rawTitle : `${rawTitle} - IT Tools Collection`
  const description = t(`${namespace}.description`)
  meta('description', description)
  meta('author', 'ToolkitPub')
  meta('keywords', t(`${namespace}.keywords`))
  meta('creator', 'ToolkitPub')
  meta('publisher', 'ToolkitPub')
  meta('robots', 'index, follow')
  meta('googlebot', 'index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1')
  meta('category', 'Technology')
  meta('classification', 'Business')
  meta('google-site-verification', 'ug5B82ON5ecwi32czM2KeTKgiBdpf84aNw93YyYsz68')
  // Upstream emits this as a metadata tag, rather than a JSON-LD script.
  meta('application/ld+json', JSON.stringify({
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'IT Tools Collection',
    description: homeDescription,
    url: urlFor(locale, ''), applicationCategory: 'DeveloperApplication', operatingSystem: 'All',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@type': 'Organization', name: 'ToolkitPub' },
  }))

  link('canonical', pageUrl)
  const alternateLocales = toolId === 'json-key-fixer' && isTool
    ? ['en', 'zh', 'hi', 'de']
    : [defaultLocale, ...locales.filter(language => language !== defaultLocale)]
  for (const alternateLocale of alternateLocales) {
    const origin = toolId === 'json-key-fixer' && isTool ? baseUrl.replace(/\/$/, '') : productionUrl
    link('alternate', urlFor(alternateLocale, pagePath, origin), alternateLocale)
  }
  if (isHome) link('alternate', urlFor(defaultLocale, ''), 'x-default')

  meta('og:title', rawTitle, true)
  meta('og:description', description, true)
  if (hasSocialPreview) {
    meta('og:type', 'website', true)
    meta('og:locale', openGraphLocales[locale as Locale] ?? openGraphLocales[defaultLocale], true)
    meta('og:url', pageUrl, true)
    meta('og:site_name', 'IT Tools Collection', true)
    const images = [
      ['og-image.png', '1200', '630', homeTitle],
    ]
    if (isHome) images.push(['og-image-small.png', '600', '315', 'IT Tools Collection Tools Preview'])
    for (const [file, width, height, alt] of images) {
      meta('og:image', `${baseUrl.replace(/\/$/, '')}/${file}`, true)
      meta('og:image:width', width, true)
      meta('og:image:height', height, true)
      meta('og:image:alt', alt, true)
    }
  } else {
    if (isChangelog || pageMetadataTools.has(toolId!) || toolId === 'docker-cheatsheet' || toolId === 'json-key-fixer') meta('og:type', 'website', true)
    if (isChangelog || toolId === 'linux-log-helper' || (isTool && !pageMetadataTools.has(toolId!))) meta('og:url', pageUrl, true)
  }

  meta('twitter:card', 'summary_large_image')
  meta('twitter:title', rawTitle)
  meta('twitter:description', description)
  if (!isTool || hasSocialPreview) {
    meta('twitter:site', '@ToolkitPub')
    meta('twitter:creator', '@ToolkitPub')
    meta('twitter:image', `${baseUrl.replace(/\/$/, '')}/og-image.png`)
  }
  return { title, tags }
}

export function applySeoHead(head: SeoHead, locale: string) {
  document.title = head.title
  document.documentElement.lang = locale
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  document.head.querySelectorAll('[data-seo], meta[name="description"], meta[name="keywords"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], link[rel="alternate"]').forEach(element => element.remove())
  for (const { tag, attrs } of head.tags) {
    const element = document.createElement(tag)
    element.dataset.seo = 'true'
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value)
    document.head.append(element)
  }
}
