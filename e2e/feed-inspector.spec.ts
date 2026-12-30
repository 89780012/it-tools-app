import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { feedExample } from '../src/lib/feed-inspector'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'feed-inspector'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/feed-inspector-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, feedInspector: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    tool, t, w, button, guide: tools[id], run: button(t.inspect),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    status: tool.getByRole('status').first(), error: tool.getByRole('alert'),
    entries: tool.getByRole('list', { name: t.entries, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('reports XML errors, inspects and paginates Atom, exports the complete report and clears the form', async ({ page }) => {
  const externalRequests: string[] = []
  await page.route('https://feed-fixture.invalid/**', request => {
    externalRequests.push(request.request().url())
    return request.abort()
  })
  await page.goto(route)
  const f = controls(page)
  await f.source.fill('<rss version="2.0"><channel></rss>')
  await f.run.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.xml)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAttribute('aria-describedby', /feed-inspector-error/)

  await f.source.fill('<feed/>')
  await f.run.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.format)
  const entries = Array.from({ length: 8 }, (_, index) =>
    `<entry><id>entry-${index + 1}</id><title>Article ${index + 1}</title><link href="/news/${index + 1}"/></entry>`,
  ).join('')
  await f.source.fill(`<feed xmlns="http://www.w3.org/2005/Atom" xml:base="https://feed-fixture.invalid/">
    <title>News and updates</title><link rel="self" href="https://feed-fixture.invalid/feed.xml"/><link href="/news"/>
    ${entries}<entry><id>entry-1</id><title type="html">&lt;img src="https://feed-fixture.invalid/image.png"&gt;</title>
    <updated>2026-12-21T09:00:00Z</updated><link href="https://feed-fixture.invalid/article"/></entry>
    <entry><id>entry-10</id><link rel="enclosure" href="https://feed-fixture.invalid/audio.mp3"/></entry></feed>`)
  await f.run.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.status).toHaveText('Atom 1.0 · Entries: 10')
  await expect(f.tool.getByRole('heading', { name: 'News and updates' })).toBeVisible()
  await expect(f.tool.locator('dl').first().locator('dd')).toHaveText(['1', '1', '1'])
  await expect(f.entries.getByRole('listitem')).toHaveCount(8)
  await f.button('Next').press('Enter')
  await expect(f.tool.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  await expect(f.entries).toHaveAttribute('start', '9')
  await expect(f.entries.getByRole('listitem')).toHaveCount(2)
  await expect(f.entries.getByText(f.t.duplicateId)).toBeVisible()
  await expect(f.entries.getByText('<img src="https://feed-fixture.invalid/image.png">')).toBeVisible()
  await expect(f.entries.getByRole('heading', { name: f.t.untitledEntry })).toBeVisible()
  await expect(f.entries.locator('a, img')).toHaveCount(0)
  expect(externalRequests).toEqual([])
  await expect(f.button('Next')).toBeDisabled()

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(copied)
  expect(report.link).toBe('/news')
  expect(report.entries).toHaveLength(10)
  expect(report.entries[0]).toMatchObject({ link: '/news/1', duplicateId: false })
  expect(report.entries[8]).toMatchObject({ id: 'entry-1', updated: '2026-12-21T09:00:00Z', duplicateId: true })
  expect(report.entries[9]).toMatchObject({ title: null, link: null })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('feed-report.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(copied)
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.t.copyError, { exact: true })).toBeVisible()

  await f.source.fill(feedExample)
  await expect(f.entries).toHaveCount(0)
  await expect(f.button(f.w.download)).toHaveCount(0)
  await f.run.press('Enter')
  await expect(f.status).toHaveText('RSS 2.0 · Entries: 2')
  await f.button(f.w.clear).press('Enter')
  await expect(f.source).toHaveValue('')
  await expect(f.source).toBeFocused()
  await expect(f.status).toHaveText(f.t.waiting)
})

test('finds the inspector in the localized catalog, sidebar, keyboard search and saved views', async ({ page }) => {
  const search = page.getByTestId('tool-search')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('播客订阅')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const api = sidebar.getByTestId('sidebar-category-api')
  await api.click()
  const preview = api.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/curl-converter')
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'api')!
  const targetPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36)
  for (let current = 0; current < targetPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('duplicate GUID')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.getByRole('main').locator('a[href="/tools/xpath-tester"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').press('Enter')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('uses localized controls, errors and FAQ in all 12 languages at 320 pixels', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 320, height: 844 })
  for (const locale of locales) {
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()

    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await expect(f.source).toBeFocused()
    await f.source.fill('<rss version="2.0"/>')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.channel)
    await f.button(f.w.example).click()
    await expect(f.source).toHaveValue(feedExample)
    await expect(f.source).toHaveCSS('direction', 'ltr')
    await f.run.click()
    await expect(f.error).toHaveCount(0)
    const count = new Intl.NumberFormat(locale).format(2)
    await expect(f.status).toHaveText(f.t.summary.replace('{format}', 'RSS 2.0').replace('{count}', count))
    await expect(f.entries.getByRole('listitem')).toHaveCount(2)
    await expect(f.tool.getByRole('group', { name: f.t.report })).toBeVisible()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/(?:feedInspector|tools\.feed-inspector|workbench|catalogNavigation)\.[a-zA-Z]\w*/)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['ar', 'hi', 'zh'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-320px.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('fits phone and desktop layouts in both light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await f.run.press('Enter')

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.entries.getByRole('listitem')).toHaveCount(2)
      const input = (await f.source.boundingBox())!
      const result = (await f.status.boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(input.y + input.height)
      else expect(result.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
