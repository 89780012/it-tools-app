import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'resistor-network-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/resistor-network-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, resistorNetwork: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    t, guide: tools[id], workbench, tool,
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    equivalent: tool.getByTestId('equivalent-resistance'),
    error: tool.getByRole('alert'),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('combines parallel branches containing series resistors and copies and downloads normalized ohms', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill('1k, 1.2 kΩ\n\n0.0022 MΩ\n1100')
  await f.source.press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.equivalent).toHaveText('550 Ω')
  await expect(f.tool.getByText('Branch on line 3', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('Branch on line 2', { exact: true })).toHaveCount(0)
  await expect(f.tool.getByText('2.2 kΩ', { exact: true })).toHaveCount(2)

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard)).toEqual({
    equivalentOhms: 550,
    branches: [
      { line: 1, resistorsOhms: [1000, 1200], totalOhms: 2200 },
      { line: 3, resistorsOhms: [2200], totalOhms: 2200 },
      { line: 4, resistorsOhms: [1100], totalOhms: 1100 },
    ],
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('resistor-network.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
  expect(dataRequests).toEqual([])

  await f.source.fill('1 MΩ\n0')
  await f.button(f.t.calculate).click()
  await expect(f.equivalent).toHaveText('0 Ω')
})

test('reports the invalid value position, clears stale output and returns focus to the input', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await f.button(f.t.calculate).click()
  await expect(f.equivalent).toHaveText('55 Ω')

  await f.source.fill('100\n\n120, -30')
  await expect(f.equivalent).toHaveCount(0)
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.button(f.t.calculate).click()
  const message = f.t.errors.invalidValue.replace('{line}', '3').replace('{position}', '2')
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

test('discovers the tool through localized search, the full category and the global keyboard search', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('总阻值')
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
  await page.getByTestId('tool-search').fill('equivalent resistance')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('parallel resistors')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/resistor-color-code-calculator"]')).toBeVisible()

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

test('localizes the inputs, errors, results, social metadata and help in all 12 languages', async ({ page }, info) => {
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
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.source).toHaveAccessibleDescription(f.t.hint)

    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await f.source.fill('1\n20, 101 MΩ')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.valueLimit.replace('{line}', n.format(2)).replace('{position}', n.format(2)))
    await f.button(f.workbench.example).click()
    await f.button(f.t.calculate).click()
    await expect(f.equivalent).toHaveText(`${n.format(55)} Ω`)
    await expect(f.tool.getByRole('heading', { name: f.t.branchTotals })).toBeVisible()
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
    await expect(page.locator('main')).not.toContainText(/resistorNetwork\.|tools\.resistor-network-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await expect(f.equivalent).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('fits the result, action controls and input in light and dark themes on desktop and mobile', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.calculate).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.equivalent).toHaveText('55 Ω')
      await expect(f.button(f.workbench.download)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
