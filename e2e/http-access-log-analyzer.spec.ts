import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'http-access-log-analyzer'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/http-access-log-analyzer-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, httpAccessLogAnalyzer: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const table = tool.getByRole('table', { name: t.topPaths })
  return {
    t, guide: tools[id], workbench, tool, table,
    rows: table.locator('tbody tr'),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    error: tool.getByRole('alert'),
    details: tool.locator('details').filter({ hasText: t.statusCodes }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('summarizes traffic and exports the full path ranking and counts locally', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill([
    '192.0.2.10 - - [24/Dec/2026:02:05:00 +0000] "GET /docs?q=private HTTP/1.1" 200 9007199254740993 "-" "Agent"',
    '192.0.2.10 - - [24/Dec/2026:09:00:00 +0800] "GET /docs HTTP/1.1" 200 0',
    '192.0.2.10 - - [24/Dec/2026:01:00:00 +0000] "broken request" 400 -',
    ...Array.from({ length: 11 }, (_, index) =>
      `192.0.2.10 - - [24/Dec/2026:01:00:00 +0000] "GET /old/${index} HTTP/1.1" 503 1`),
  ].join('\n'))
  await f.source.press('Tab')
  await expect(f.button(f.t.analyze)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Requests analyzed: 14', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('Distinct paths: 12 · Requests without a path: 1', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('9,007,199,254,741,004', { exact: true })).toBeVisible()
  await expect(f.tool.locator('time').first()).toHaveAttribute('datetime', '2026-12-24T01:00:00.000Z')
  await expect(f.tool.locator('time').last()).toHaveAttribute('datetime', '2026-12-24T02:05:00.000Z')
  await expect(f.rows).toHaveCount(10)
  await expect(f.rows.first().getByRole('cell').first()).toHaveText('/docs')
  await expect(f.rows.first().getByRole('cell').last()).toHaveText('2')
  await f.details.locator('summary').press('Enter')
  await expect(f.details).toHaveAttribute('open', '')
  expect(await f.details.locator('dt').allTextContents()).toEqual(['200', '400', '503'])
  expect(await f.details.locator('dd').allTextContents()).toEqual(['2', '1', '11'])

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('http-access-log.json')
  const file = readFileSync(await download.path(), 'utf8')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(file)
  const report = JSON.parse(file)
  expect(report).toMatchObject({ entries: 14, responseBytes: '9007199254741004', entriesWithoutByteCount: 1, entriesWithoutPath: 1 })
  expect(report.paths).toHaveLength(12)
  expect(report.paths[0]).toEqual({ path: '/docs', count: 2 })
  expect(file).not.toMatch(/q=private|192\.0\.2\.10|Agent/)
  expect(dataRequests).toEqual([])
})

test('reports physical line numbers, removes stale results and clears input', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await f.button(f.t.analyze).click()
  await expect(f.rows).toHaveCount(3)
  await f.source.fill('\n\n192.0.2.10 - - [30/Feb/2026:01:00:00 +0000] "GET / HTTP/1.1" 200 0')
  await expect(f.table).toHaveCount(0)
  await f.button(f.t.analyze).click()
  const error = f.t.errors.timestamp.replace('{line}', '3')
  await expect(f.error).toHaveText(error)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${error}`)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('finds the tool through the API category, localized search, keyboard search and saved views', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('访问日志')
  await expect(card.getByRole('link', { name: /HTTP 访问日志分析器/ })).toHaveAttribute('href', `/zh${route}`)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/curl-converter')
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('access log parser')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(form(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/linux-log-helper"]')).toBeVisible()

  const favorite = page.getByTestId('tool-page-favorite')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('renders localized form, successful and invalid results, and help in all 12 locales', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const format = new Intl.NumberFormat(locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)

    await f.button(f.t.analyze).click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.source.fill('\ninvalid log entry')
    await f.button(f.t.analyze).click()
    await expect(f.error).toHaveText(f.t.errors.format.replace('{line}', format.format(2)))
    await f.button(f.workbench.example).click()
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await f.button(f.t.analyze).click()
    await expect(f.tool.getByText(f.t.summary.replace('{entries}', format.format(4)), { exact: true })).toBeVisible()
    await expect(f.rows).toHaveCount(3)
    await expect(f.rows.first().locator('bdi')).toHaveAttribute('dir', 'ltr')
    await expect(f.button(f.workbench.copy)).toBeEnabled()
    await expect(f.button(f.workbench.download)).toBeEnabled()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/httpAccessLogAnalyzer\.|tools\.http-access-log-analyzer\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('supports both themes on mobile and desktop and contains long paths on narrow screens', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.analyze).click()
  await f.details.locator('summary').click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.table).toBeVisible()
      expect(await f.table.getByRole('columnheader', { name: f.t.count, exact: true }).evaluate(cell => {
        const text = document.createRange()
        text.selectNodeContents(cell)
        return text.getClientRects().length
      })).toBe(1)
      await expect(f.button(f.workbench.download)).toBeEnabled()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 320, height: 844 })
  const path = '/' + 'segment'.repeat(100)
  await f.source.fill(`192.0.2.10 - - [24/Dec/2026:01:00:00 +0000] "GET ${path} HTTP/1.1" 200 99999999999999999999`)
  await f.button(f.t.analyze).click()
  await expect(f.rows.first().getByRole('cell').first()).toHaveText(`${path.slice(0, 159)}…`)
  expect(await f.table.evaluate(table => table.scrollWidth <= table.clientWidth + 1)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})
