import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'pairwise-test-generator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/pairwise-test-generator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, pairwiseTestGenerator: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    t, guide: tools[id], workbench, tool,
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    table: tool.getByRole('table', { name: t.matrix, exact: true }),
    error: tool.getByRole('alert'),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('covers every value pair, pages the preview and exports the complete result locally', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const browsers = ['Chrome', 'Firefox', 'Safari', 'Edge']
  const locales = ['en-US', 'zh-CN', 'مرحبا']
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill(`Browser: ${browsers.join(' | ')}\nLocale: ${locales.join(' | ')}`)
  await f.source.press('Tab')
  await expect(f.button(f.t.generate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Test cases: 12 · Value pairs covered: 12 · Exhaustive combinations: 12')).toBeVisible()
  await expect(f.table.getByRole('row')).toHaveCount(11)
  await expect(f.button('Previous')).toBeDisabled()
  await f.button('Next').press('Enter')
  await expect(f.table.getByRole('row')).toHaveCount(3)
  await expect(f.table.getByRole('rowheader', { name: '11', exact: true })).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard)).toEqual(browsers.flatMap(Browser => locales.map(Locale => ({ Browser, Locale }))))
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('pairwise-tests.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
  await f.button('Previous').click()
  await expect(f.table.getByRole('row')).toHaveCount(11)
  expect(dataRequests).toEqual([])
})

test('reports invalid lines, removes stale results and restores focus on clear', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.t.generate).click()
  await expect(f.error).toHaveText('Enter 2 to 12 parameters on separate lines.')
  await expect(f.source).toBeFocused()
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await f.button(f.t.generate).click()
  await expect(f.table).toBeVisible()

  await f.source.fill('Browser: Chrome | Firefox\n\nTheme: Light | Light')
  await expect(f.table).toHaveCount(0)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  await f.button(f.t.generate).click()
  const message = 'Line 3 repeats a value for the same parameter.'
  await expect(f.error).toHaveText(message)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${message}`)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('finds the tool through the whole category, localized search and keyboard search', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('两两组合')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('tool-search').fill('combinatorial test matrix')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('all pairs testing')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/combinations-permutations"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes controls, errors, results, social metadata and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = controls(page, locale)
    const n = new Intl.NumberFormat(locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')

    await f.button(f.t.generate).click()
    await expect(f.error).toHaveText(f.t.errors.parameterCount.replace('{min}', n.format(2)).replace('{max}', n.format(12)))
    await f.button(f.workbench.example).click()
    await f.button(f.t.generate).click()
    const summary = f.t.summary.replace('{cases}', n.format(9)).replace('{pairs}', n.format(37)).replace('{full}', n.format(36))
    await expect(f.tool.getByText(summary, { exact: true })).toBeVisible()
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.table.getByRole('columnheader')).toHaveCount(5)
    await expect(f.button(f.workbench.copy)).toBeEnabled()
    await expect(f.button(f.workbench.download)).toBeEnabled()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(f.tool).not.toContainText(/pairwiseTestGenerator\.|tools\.pairwise-test-generator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('supports both themes at desktop and mobile widths and keeps wide tables keyboard scrollable', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.generate).click()
  const scroller = f.tool.getByRole('region', { name: f.t.matrix })
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.table).toBeVisible()
      expect(await scroller.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await f.source.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 320, height: 844 })
  await f.source.fill(Array.from({ length: 12 }, (_, index) => `Parameter ${index + 1}: ${'X'.repeat(100)} | Y`).join('\n'))
  await f.button(f.t.generate).click()
  await expect(f.table.getByRole('columnheader')).toHaveCount(13)
  await scroller.focus()
  await expect(scroller).toBeFocused()
  await scroller.press('ArrowRight')
  await expect.poll(() => scroller.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})
