import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'junit-report-viewer'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/junit-report-viewer-additions/en.json')
type Core = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, junitViewer: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Core
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id], input: tool.getByRole('textbox', { name: t.source, exact: true }),
    analyze: button(t.analyze), filter: tool.getByRole('combobox', { name: t.filter, exact: true }),
    cases: tool.getByRole('list', { name: t.cases, exact: true }), alert: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('enables the prerendered form when the localized tool loads', async ({ page }) => {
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
    await expect(f.button(f.t.openFile)).toBeDisabled()
    await expect(f.tool.getByRole('status').first()).toHaveText(f.w.loadingTool)
  } finally {
    release()
  }
  await expect(f.input).toBeEnabled()
  await f.input.fill('<testsuite><testcase name="ready"/></testsuite>')
  await f.analyze.click()
  await expect(f.cases.getByRole('heading', { name: 'ready' })).toBeVisible()
})

test('loads the sample from the keyboard, filters outcomes and exports all diagnostics', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url())
  })

  await page.goto(route)
  const f = controls(page)
  const example = f.button(f.w.example)
  await expect(example).toBeEnabled()
  await example.press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue(/<testsuites name="CI build"/)
  await f.analyze.press('Enter')
  await expect(f.tool.getByRole('status').first()).toHaveText('Test cases in XML: 4')
  for (const status of ['passed', 'failed', 'error', 'skipped']) {
    await expect(f.tool.getByTestId(`junit-count-${status}`).locator('dd')).toHaveText('1')
  }
  await f.filter.selectOption('problems')
  await expect(f.cases.locator(':scope > li')).toHaveCount(2)
  await expect(f.cases.getByRole('heading', { name: 'checks reserved stock' })).toHaveCount(0)
  const failure = f.cases.locator(':scope > li').filter({ has: page.getByRole('heading', { name: 'applies a discount' }) })
  await expect(failure).toContainText('0.031 sec')
  const diagnostic = failure.locator('pre')
  await expect(diagnostic).toBeHidden()
  await failure.locator('summary').press('Enter')
  await expect(diagnostic).toBeVisible()
  await expect(diagnostic).toContainText('CartTest.java:42')

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(copied)).toMatchObject({ counts: { total: 4, passed: 1, failed: 1, error: 1, skipped: 1 }, cases: [
    { name: 'adds an item', status: 'passed' },
    { name: 'applies a discount', diagnostics: [{ message: 'Expected 19.99, got 24.99' }] },
    { name: 'connects to inventory', status: 'error' },
    { name: 'checks reserved stock', status: 'skipped' },
  ] })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('junit-report.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(copied)

  await f.button(f.w.clear).press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue('')
  await expect(f.filter).toHaveCount(0)
  await expect(f.button(f.w.download)).toHaveCount(0)
  expect(requests).toEqual([])
})

test('opens UTF-8 files, rejects invalid bytes and XML, and keeps an editable source', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.analyze.click()
  await expect(f.alert).toHaveText(f.t.errors.empty)
  await expect(f.input).toBeFocused()
  const open = f.button(f.t.openFile)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), open.press('Enter')])
  await chooser.setFiles({ name: 'bad.xml', mimeType: 'application/xml', buffer: Buffer.from([0xc3, 0x28]) })
  await expect(f.alert).toHaveText(f.t.errors.encoding)
  await expect(open).toBeFocused()
  await expect(open).toHaveAccessibleDescription(f.t.errors.encoding)

  const source = '<testsuite><testcase name="验证" time="0"/></testsuite>'
  await f.tool.getByTestId('junit-file').setInputFiles({
    name: 'results.xml', mimeType: 'application/xml', buffer: Buffer.from(`\uFEFF${source}`),
  })
  await expect(f.input).toHaveValue(source)
  await expect(f.input).toBeFocused()
  await expect(f.alert).toHaveCount(0)
  await f.analyze.click()
  await expect(f.cases.getByRole('heading', { name: '验证' })).toBeVisible()
  await expect(f.cases).toContainText('0 sec')
  await f.filter.selectOption('problems')
  await expect(f.tool.getByText(f.t.noMatches, { exact: true })).toBeVisible()

  await f.input.fill('<testsuite><testcase></testsuite>')
  await expect(f.button(f.w.download)).toHaveCount(0)
  await f.analyze.click()
  await expect(f.alert).toHaveText(f.t.errors.xml)
  await expect(f.input).toHaveAttribute('aria-invalid', 'true')
  await expect(f.input).toHaveAccessibleDescription(new RegExp('Check its tags and entities'))
  await expect(f.input).toBeFocused()
  await f.input.fill('<!DOCTYPE testsuite><testsuite/>')
  await f.analyze.click()
  await expect(f.alert).toHaveText(f.t.errors.doctype)
  await f.input.fill('<testsuite tests="2"/>')
  await f.analyze.click()
  await expect(f.tool.getByText(f.t.noRecords, { exact: true })).toBeVisible()
  await expect(f.button(f.w.download)).toBeEnabled()
})

test('bounds the visible case list and resets pagination on a new filter or analysis', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const longTrace = `${'A'.repeat(2010)} long trace end`
  const records = Array.from({ length: 17 }, (_, index) => `<testcase name="Case ${index + 1}">${index === 16
    ? `<failure message="Assertion failed">${longTrace}</failure>` : ''}</testcase>`).join('')
  await f.input.fill(`<testsuite name="Build">${records}</testsuite>`)
  await f.analyze.click()
  await expect(f.cases.locator(':scope > li')).toHaveCount(8)
  const pager = f.tool.getByRole('navigation', { name: f.t.cases })
  const next = pager.getByRole('button', { name: 'Next', exact: true })
  await next.press('Enter')
  await expect(f.cases.getByRole('heading', { name: 'Case 9', exact: true })).toBeVisible()
  await next.press('Enter')
  await expect(f.cases.locator(':scope > li')).toHaveCount(1)
  await expect(next).toBeDisabled()
  await f.filter.selectOption('problems')
  await expect(pager).toHaveCount(0)
  await expect(f.cases.getByRole('heading', { name: 'Case 17' })).toBeVisible()
  await f.cases.locator('summary').press('Enter')
  await expect(f.cases.getByText(f.t.truncated, { exact: true })).toBeVisible()
  await expect(f.cases.locator('pre')).not.toContainText('long trace end')
  await f.button(f.w.copy).click()
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const report = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))
  expect(report.cases[16].diagnostics[0].text).toBe(longTrace)
  await f.analyze.click()
  await expect(f.filter).toHaveValue('all')
  await expect(f.cases.getByRole('heading', { name: 'Case 1', exact: true })).toBeVisible()
})

test('finds the tool through the developer category, localized search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  const developerTools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const targetPage = Math.floor(developerTools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < targetPage; current++) {
    await page.getByRole('button', { name: '下一页', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-search').fill('失败用例')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('单元测试报告')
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
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('shows localized results, errors and FAQ answers in all 12 languages', async ({ page }, info) => {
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
    await expect(f.tool.getByRole('status').first()).toHaveText(f.t.waiting)
    await expect(f.button(f.t.openFile)).toBeVisible()
    await f.input.fill('<other/>')
    await f.analyze.click()
    await expect(f.alert).toHaveText(f.t.errors.root)

    await f.button(f.w.example).click()
    await f.analyze.click()
    await expect(f.tool.getByRole('status').first()).toHaveText(f.t.summary.replace('{count}', new Intl.NumberFormat(locale).format(4)))
    await expect(f.button(f.w.download)).toBeEnabled()
    await f.filter.selectOption({ label: f.t.problems })
    await expect(f.cases.locator(':scope > li')).toHaveCount(2)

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

test('fits 320px mobile, landscape and desktop layouts in light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  const example = f.button(f.w.example)
  await expect(example).toBeEnabled()
  await example.press('Enter')
  await f.analyze.press('Enter')
  await f.filter.selectOption('problems')
  await f.cases.locator('summary').first().press('Enter')
  const dock = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
  for (const [width, height] of [[320, 844], [680, 360], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const cat = (await dock.boundingBox())!
    for (const control of [f.input, f.filter, f.analyze, f.button(f.w.download)]) {
      const bounds = (await control.boundingBox())!
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(cat.x + 1)
    }
    const input = (await f.input.boundingBox())!
    const filter = (await f.filter.boundingBox())!
    if (width === 320) await expect(f.analyze).toBeInViewport({ ratio: 1 })
    if (width < 1000) expect(filter.y).toBeGreaterThan(input.y + input.height)
    else expect(filter.x).toBeGreaterThan(input.x + input.width)
    if (width === 680) continue

    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.cases.locator('pre').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
