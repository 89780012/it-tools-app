import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'server-timing-analyzer'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/server-timing-analyzer-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, serverTimingAnalyzer: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const list = tool.getByRole('list', { name: t.metricList })
  return {
    tool, t, workbench, guide: tools[id], list, metrics: list.getByRole('listitem'),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('compares durations, inspects raw parameters and exports every metric', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await expect(f.source).toBeEditable()
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill([
    'Server-Timing: app;dur=25;desc="API, orders";zone=eu, db;dur=12.5;dur=22;desc="Recent; page"',
    'server-timing: db;dur=0, cache;desc=HIT, ' + Array.from({ length: 7 }, (_, index) => `render${index};dur=2`).join(', '),
  ].join('\n'))
  await f.source.press('Tab')
  await expect(f.button(f.t.analyze)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Metrics (11) · With duration (10)', { exact: true })).toBeVisible()
  await expect(f.metrics).toHaveCount(10)
  await expect(f.metrics.nth(0).getByText('API, orders', { exact: true })).toBeVisible()
  await expect(f.metrics.nth(1).locator('[aria-hidden="true"] > div')).toHaveAttribute('style', 'width: 50%;')
  await expect(f.metrics.nth(2).getByText('0 ms', { exact: true })).toBeVisible()
  await expect(f.metrics.nth(3).getByText(f.t.missing)).toBeVisible()
  await f.metrics.nth(1).locator('summary').press('Enter')
  await expect(f.metrics.nth(1).locator('details')).toHaveAttribute('open', '')
  await expect(f.metrics.nth(1).locator('pre')).toContainText('dur="22"')
  await f.button('Next').press('Enter')
  await expect(f.metrics).toHaveCount(1)
  await expect(f.metrics.first().getByText('render6')).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()
  await f.button('Previous').press('Enter')
  await expect(f.metrics).toHaveCount(10)

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('server-timing.json')
  const file = readFileSync(await download.path(), 'utf8')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(file)
  const { metrics } = JSON.parse(file)
  expect(metrics).toHaveLength(11)
  expect(metrics[1]).toEqual({ name: 'db', durationMs: 12.5, description: 'Recent; page', parameters: [
    { name: 'dur', value: '12.5' }, { name: 'dur', value: '22' }, { name: 'desc', value: 'Recent; page' },
  ] })
  expect(metrics[3]).toMatchObject({ durationMs: null })
  expect(metrics.at(-1)).toMatchObject({ name: 'render6', durationMs: 2 })
  expect(dataRequests).toEqual([])
})

test('focuses errors with positions, removes stale output and clears the example', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const analyze = f.button(f.t.analyze)
  await analyze.click()
  await expect(f.source).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.required)
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await analyze.click()
  await expect(f.metrics).toHaveCount(4)
  await f.source.fill('Server-Timing: app;dur=1\nServer-Timing: db;dur=-1')
  await expect(f.metrics).toHaveCount(0)
  await analyze.click()
  const error = f.t.errors.duration.replace('{line}', '2').replace('{column}', '23')
  await expect(f.error).toHaveText(error)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${error}`)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.source).toBeFocused()
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('finds the tool in the API category, localized search, keyboard search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('后端耗时')
  await expect(card.getByRole('link', { name: 'Server-Timing 响应头分析器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('backend latency')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: /Server-Timing Analyzer/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Server-Timing Analyzer' })).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/har-analyzer"]')).toBeVisible()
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

test('renders localized controls, results, errors and FAQ in all twelve locales', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)

    await f.button(f.t.analyze).click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.workbench.example).click()
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await f.button(f.t.analyze).click()
    await expect(f.metrics).toHaveCount(4)
    await expect(f.metrics.first().getByText('84.6 ms')).toBeVisible()
    await expect(f.metrics.nth(2).getByText(f.t.missing)).toBeVisible()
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
    await expect(answer).toBeInViewport({ ratio: 1 })
    await expect(f.tool).not.toContainText(/serverTimingAnalyzer\.|tools\.server-timing-analyzer\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the comparison and export usable in both themes on mobile and desktop', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.analyze).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.list).toBeVisible()
      await expect(f.button(f.workbench.download)).toBeEnabled()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 320, height: 844 })
  const longToken = 'header-token-'.repeat(50)
  await f.source.fill(`${longToken};ext=${longToken};dur=2`)
  await f.button(f.t.analyze).click()
  await f.metrics.first().locator('summary').click()
  await expect(f.metrics.first().locator('pre')).toBeVisible()
  expect(await f.list.evaluate(list => list.scrollWidth <= list.clientWidth)).toBe(true)
})
