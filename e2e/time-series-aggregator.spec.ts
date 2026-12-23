import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'time-series-aggregator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/time-series-aggregator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, timeSeriesAggregator: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    interval: tool.getByRole('textbox', { name: t.interval, exact: true }),
    empty: tool.getByRole('checkbox', { name: t.includeEmpty, exact: true }),
    table: tool.getByRole('table', { name: t.preview, exact: true }),
    scrollRegion: tool.getByRole('region', { name: t.preview, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('aggregates offset timestamps and exports the complete CSV beyond the preview page', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await expect(f.source).toBeEditable()
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill([
    'timestamp,value', '2026-01-12T09:11:00Z,8',
    '2026-01-12T10:00:20+01:00,0.1', '2026-01-12T09:00:00Z,0.2',
  ].join('\n'))
  await f.interval.fill('1')
  await f.empty.check()
  await f.empty.press('Tab')
  await expect(f.button(f.t.aggregate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Samples (3) · Windows (12) · Empty windows (10)', { exact: true })).toBeVisible()
  await expect(f.table.locator('tbody tr')).toHaveCount(10)
  await expect(f.table.locator('tbody tr').first().getByRole('cell')).toHaveText(['2', '0.3', '0.15', '0.1', '0.2'])
  await f.button('Next').press('Enter')
  await expect(f.table.locator('tbody tr')).toHaveCount(2)
  await expect(f.table.getByRole('rowheader', { name: '2026-01-12T09:11:00Z' })).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()
  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  const csv = readFileSync(await download.path(), 'utf8')
  expect(download.suggestedFilename()).toBe('time-series.csv')
  expect(clipboard.replace(/\r\n/g, '\n')).toBe(csv.replace(/\r\n/g, '\n'))
  const lines = csv.trimEnd().split('\r\n')
  expect(lines).toHaveLength(13)
  expect(lines.slice(0, 3)).toEqual([
    'start_utc,count,sum,mean,min,max', '2026-01-12T09:00:00Z,2,0.3,0.15,0.1,0.2', '2026-01-12T09:01:00Z,0,,,,',
  ])
  expect(lines.at(-1)).toBe('2026-01-12T09:11:00Z,1,8,8,8,8')
  expect(dataRequests).toEqual([])
})

test('identifies faulty records and interval constraints, removes stale output and clears the form', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const aggregate = f.button(f.t.aggregate)
  await aggregate.click()
  await expect(f.source).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.required)

  await f.button(f.workbench.example).click()
  await expect(f.table.locator('tbody tr')).toHaveCount(4)
  await f.interval.fill('0')
  await expect(f.table).toHaveCount(0)
  await f.interval.press('Enter')
  await expect(f.interval).toBeFocused()
  await expect(f.interval).toHaveAccessibleDescription(f.t.errors.interval)
  await expect(f.interval).toHaveAttribute('aria-invalid', 'true')

  await f.interval.fill('1')
  await f.source.fill('timestamp,value\n2026-01-12T09:00:00Z,1\n2026-01-13T09:00:00,2')
  await aggregate.click()
  await expect(f.source).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.timestamp.replace('{row}', '2'))
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${f.t.errors.timestamp.replace('{row}', '2')}`)

  await f.source.fill('timestamp,value\n2026-01-12T09:00:00Z,1\n2026-01-14T09:00:00Z,2')
  await aggregate.click()
  await expect(f.interval).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.bucketLimit.replace('{windows}', '2,000'))
  await expect(f.button(f.workbench.download)).toHaveCount(0)

  await f.empty.uncheck()
  await aggregate.click()
  await expect(f.table.locator('tbody tr')).toHaveCount(2)
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.interval).toHaveValue('15')
  await expect(f.empty).not.toBeChecked()
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('discovers the tool in the developer category, both searches and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('时间序列重采样')
  await expect(card.getByRole('link', { name: '时间序列聚合器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(group => group.id === 'developer')!
  const catalogPage = Math.floor(developer.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let pageNumber = 1; pageNumber < catalogPage; pageNumber++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('resample time series')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: /Time Series Aggregator/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Time Series Aggregator' })).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/csv-column-profiler"]')).toBeVisible()
  await expect(page.locator('main a[href="/tools/time-converter"]')).toBeVisible()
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

test('renders controls, errors, statistics and FAQ across all locales including narrow RTL', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)

    await f.button(f.t.aggregate).click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.workbench.example).click()
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.interval).toHaveAttribute('dir', 'ltr')
    await expect(f.empty).toBeChecked()
    if (locale === 'ar') {
      await f.interval.fill('١٥')
      await f.interval.press('Enter')
    }
    for (const column of Object.values(f.t.columns)) {
      await expect(f.table.getByRole('columnheader', { name: column, exact: true })).toBeVisible()
    }
    await expect(f.table.getByRole('rowheader', { name: '2026-01-12T09:30:00Z' }).locator('time')).toHaveAttribute('dir', 'ltr')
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
    await expect(f.tool).not.toContainText(/timeSeriesAggregator\.|tools\.time-series-aggregator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the table and export controls usable in dark and light modes on desktop and mobile', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.button(f.workbench.download)).toBeEnabled()
      await f.scrollRegion.focus()
      await expect(f.scrollRegion).toBeFocused()
      const horizontalSpace = await f.scrollRegion.evaluate(region => region.scrollWidth - region.clientWidth)
      if (width === 390) {
        expect(horizontalSpace).toBeGreaterThan(0)
        await page.keyboard.press('ArrowRight')
        await expect.poll(() => f.scrollRegion.evaluate(region => region.scrollLeft)).toBeGreaterThan(0)
      } else {
        expect(horizontalSpace).toBe(0)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await f.scrollRegion.evaluate(region => region.scrollTo({ left: 0, behavior: 'instant' }))
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
