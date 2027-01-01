import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'
import type { SvgPathReport } from '../src/lib/svg-path-length'

const id = 'svg-path-length-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/svg-path-length-calculator-additions/en.json')
type Core = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, svgPathLength: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Core
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    input: tool.getByRole('textbox', { name: t.path, exact: true }),
    intervals: tool.getByRole('textbox', { name: t.intervals, exact: true }),
    measure: button(t.measure), status: tool.getByRole('status').first(),
    alert: tool.getByRole('alert'), table: tool.getByRole('table', { name: t.points }),
    preview: tool.getByTestId('svg-path-preview'),
  }
}

async function copyReport(page: Page) {
  const f = controls(page)
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const json = await page.evaluate(() => navigator.clipboard.readText())
  return { json, report: JSON.parse(json) as SvgPathReport }
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
})

test('keeps the prerendered form inactive until the tool loads', async ({ page }) => {
  const dictionary = /\/assets\/messages-en-[\w-]+\.js$/
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(dictionary, async request => {
    await pending
    await request.continue()
  })
  const f = controls(page)
  try {
    await Promise.all([page.goto(route, { waitUntil: 'domcontentloaded' }), page.waitForRequest(dictionary)])
    await expect(f.input).toBeDisabled()
    await expect(f.measure).toBeDisabled()
    await expect(f.status).toHaveText(f.w.loadingTool)
  } finally {
    release()
  }
  await expect(f.input).toBeEnabled()
  await expect(f.status).toHaveText(f.t.waiting)
})

test('measures a path at equal distances and exports the exact samples', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  await page.goto(route)
  const f = controls(page)
  const example = f.button(f.w.example)
  await expect(example).toBeEnabled()
  await example.press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue(/^M 10 90 C/)
  await f.measure.press('Enter')
  await expect(f.preview.locator('circle')).toHaveCount(11)

  await f.input.fill('M0,0 L20,0')
  await expect(f.preview).toHaveCount(0)
  await expect(f.button(f.w.copy)).toHaveCount(0)
  await f.intervals.fill('2')
  await f.intervals.press('Enter')
  await expect(f.status).toHaveText(f.t.total.replace('{length}', '20'))
  await expect(f.table.locator('tbody tr')).toHaveCount(3)
  await expect(f.table.locator('tbody tr').nth(1).getByRole('cell')).toHaveText(['10', '10', '0'])
  const { json, report } = await copyReport(page)
  expect(report).toEqual({
    totalLength: 20, samples: [{ distance: 0, x: 0, y: 0 }, { distance: 10, x: 10, y: 0 }, { distance: 20, x: 20, y: 0 }],
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('svg-path-length.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(json)

  await f.button(f.w.clear).press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue('')
  await expect(f.intervals).toHaveValue('10')
  await expect(f.table).toHaveCount(0)
  expect(apiRequests).toEqual([])
})

test('rejects syntax, numeric limits and invalid interval counts with field-linked errors', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.measure.click()
  await expect(f.alert).toHaveText(f.t.errors.empty)
  for (const [source, message] of [
    ['<path d="M0 0"/>', f.t.errors.syntax.replace('{position}', '1')],
    ['M0 0 L10 0 A10 10 0 0 2 20 0', f.t.errors.syntax.replace('{position}', '23')],
    ['M0 0 H1e9', f.t.errors.range.replace('{position}', '7')],
    ['M0 0'.padEnd(12_001), f.t.errors.tooLong],
  ]) {
    await f.input.fill(source)
    await f.measure.click()
    await expect(f.alert).toHaveText(message)
    await expect(f.input).toBeFocused()
    await expect(f.input).toHaveAttribute('aria-invalid', 'true')
    await expect(f.input).toHaveAccessibleDescription(`${f.t.hint} ${message}`)
    await expect(f.button(f.w.download)).toHaveCount(0)
  }
  await f.input.fill('M0 0 L10 0')
  await f.intervals.fill('101')
  await f.measure.click()
  await expect(f.alert).toHaveText(f.t.errors.intervals)
  await expect(f.intervals).toBeFocused()
  await expect(f.intervals).toHaveAccessibleDescription(f.t.errors.intervals)
  await f.intervals.fill('1')
  await f.measure.click()
  await expect(f.alert).toHaveCount(0)
  await expect(f.table.locator('tbody tr')).toHaveCount(2)
})

test('handles zero length, closing segments, arcs and disconnected subpaths', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.input.fill('M12 34')
  await f.measure.click()
  await expect(f.table.locator('tbody tr')).toHaveCount(1)
  expect((await copyReport(page)).report).toEqual({ totalLength: 0, samples: [{ distance: 0, x: 12, y: 34 }] })
  await f.input.fill('M0 0 H3 V4 Z')
  await f.measure.click()
  await expect(f.status).toHaveText(f.t.total.replace('{length}', '12'))
  expect((await copyReport(page)).report.samples.at(-1)).toEqual({ distance: 12, x: 0, y: 0 })

  await f.input.fill('M0 0 A10 10 0 0120 0 M30 0 h10')
  await f.intervals.fill('100')
  await f.measure.click()
  const { report } = await copyReport(page)
  expect(report.totalLength).toBeCloseTo(10 * Math.PI + 10, 1)
  expect(report.samples).toHaveLength(101)
  expect(report.samples.at(-1)).toEqual({ distance: report.totalLength, x: 40, y: 0 })
  await expect(f.preview.locator('circle')).toHaveCount(101)
  const tableRegion = f.tool.getByRole('region', { name: f.t.points, exact: true })
  await tableRegion.press('End')
  await expect(tableRegion).toBeFocused()
  await expect.poll(() => tableRegion.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
})

test('finds the new route through its full category, search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-frontend')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const link = page.getByTestId(`tool-card-${id}`).getByRole('link')
  const frontend = visibleToolsConfig.find(group => group.id === 'frontend')!
  const targetIndex = frontend.tools.findIndex(tool => tool.id === id)
  expect(targetIndex).toBeGreaterThanOrEqual(0)
  for (let current = 0; current < Math.floor(targetIndex / 36); current++) {
    await page.getByRole('button', { name: '下一页', exact: true }).click()
  }
  await expect(link).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-search').fill('描边动画')
  await expect(link).toHaveAttribute('href', `/zh${route}`)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('路径采样')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="/zh${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === `/zh${route}`)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(link).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(link).toHaveAttribute('href', `/zh${route}`)
})

test('renders localized results, errors and expandable FAQ answers in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.input).toHaveCSS('direction', 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      await expect(page.locator(selector)).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    }
    await expect(f.status).toHaveText(f.t.waiting)
    await f.input.fill('L0 0')
    await f.measure.click()
    await expect(f.alert).toHaveText(f.t.errors.syntax.replace('{position}', new Intl.NumberFormat(locale).format(1)))
    await f.button(f.w.example).click()
    await f.measure.click()
    await expect(f.status).toHaveText(new RegExp(f.t.total.split('{length}')[0]))
    await expect(f.table.locator('tbody tr')).toHaveCount(11)
    await expect(f.button(f.w.download)).toBeEnabled()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = page.getByRole('button', { name: f.guide.faq[0].question, exact: true })
    await expect(faq).toHaveAttribute('aria-expanded', 'false')
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(f.guide.faq[0].answer, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['ar', 'zh', 'hi'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('fits narrow mobile, landscape and desktop viewports in light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.measure.click()
  const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
  for (const [width, height] of [[320, 844], [680, 360], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const catBox = (await cat.boundingBox())!
    for (const item of [f.input, f.intervals, f.measure, f.preview, f.button(f.w.download)]) {
      const box = (await item.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(catBox.x + 1)
    }
    if (width === 320) await expect(f.measure).toBeInViewport({ ratio: 1 })
    const input = (await f.input.boundingBox())!
    const preview = (await f.preview.boundingBox())!
    if (width < 1000) expect(preview.y).toBeGreaterThan(input.y + input.height)
    else expect(preview.x).toBeGreaterThan(input.x + input.width)

    for (const theme of width === 680 ? ['Light'] : ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(0)
      await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
