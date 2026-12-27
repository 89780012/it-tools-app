import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'bandwidth-delay-product-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/bandwidth-delay-product-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { bandwidthDelayProduct: t, tools } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    rate: tool.getByRole('textbox', { name: t.rate, exact: true }),
    rateUnit: tool.getByRole('combobox', { name: t.rateUnit }),
    rtt: tool.getByRole('textbox', { name: t.rtt, exact: true }),
    window: tool.getByRole('textbox', { name: t.window, exact: true }),
    windowUnit: tool.getByRole('combobox', { name: t.windowUnit }),
    calculate: button(t.calculate),
    error: tool.getByRole('alert'),
    results: tool.locator('dl'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('calculates by keyboard, exports the estimate and compares a larger window', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.rate).toBeFocused()
  for (const [from, to] of [[f.rate, f.rateUnit], [f.rateUnit, f.rtt], [f.rtt, f.window],
    [f.window, f.windowUnit], [f.windowUnit, f.calculate]]) {
    await from.press('Tab')
    await expect(to).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(f.results.getByText('1,000,000 B', { exact: true })).toHaveCount(2)
  await expect(f.results.getByText('26.2144 Mbps', { exact: true })).toBeVisible()
  await expect(f.results.getByText('26.2144%', { exact: true })).toBeVisible()

  const expected = [f.t.report, `${f.t.rate}: 100 Mbps`, `${f.t.rtt}: 80`, `${f.t.window}: 256 KiB`, '',
    `${f.t.inFlight}: 1,000,000 B`, `${f.t.minimum}: 1,000,000 B`, `${f.t.throughput}: 26.2144 Mbps`,
    `${f.t.utilization}: 26.2144%`].join('\n')
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  const downloadPromise = page.waitForEvent('download')
  await f.button(f.w.download).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('bandwidth-delay-product.txt')
  expect(readFileSync(await download.path(), 'utf8')).toBe(expected)

  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: async () => { throw new Error('Blocked') } })
  })
  await f.button(f.w.copy).click()
  await expect(f.tool.getByText(f.t.copyError, { exact: true })).toBeVisible()

  await f.windowUnit.selectOption('MiB')
  await expect(f.results).toHaveCount(0)
  await f.window.fill('1')
  await f.calculate.click()
  await expect(f.results.getByText('100 Mbps', { exact: true })).toBeVisible()
  await expect(f.results.getByText('100%', { exact: true })).toBeVisible()
  await f.window.fill('')
  await f.calculate.click()
  await expect(f.results).toBeVisible()
  await expect(f.results.getByText(f.t.throughput)).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.rate).toBeFocused()
  for (const field of [f.rate, f.rtt, f.window]) await expect(field).toHaveValue('')
  await expect(f.windowUnit).toHaveValue('KiB')
  await expect(f.results).toHaveCount(0)
})

test('finds the tool through the category, search, favorites and recent views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('时延带宽积')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const network = sidebar.getByTestId('sidebar-category-network')
  await network.click()
  await expect(network.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-network').click()
  await expect(page.getByTestId('category-network')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('BDP TCP receive window')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(form(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('localizes results, validation and FAQ in all twelve languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const html = page.locator('html')
    const f = form(page, locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.rate).toHaveAttribute('dir', 'ltr')
    await expect(f.rateUnit).toHaveValue('Mbps')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await expect(f.rate).toHaveAttribute('aria-invalid', 'true')
    await expect(f.rate).toBeFocused()
    await f.button(f.w.example).click()
    await f.rate.fill('1e3')
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.decimal)
    await f.rate.fill(locale === 'ar' ? '٠٫١' : '0,1')
    await f.rateUnit.selectOption('Gbps')
    await f.rtt.fill('0')
    await f.calculate.click()
    const number = new Intl.NumberFormat(locale)
    await expect(f.error).toHaveText(f.t.errors.range.replace('{max}', number.format(1_000_000)))
    await expect(f.rtt).toBeFocused()
    await f.rtt.fill(locale === 'ar' ? '٨٠' : '80')
    await f.window.fill('1.5')
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.integer)
    await expect(f.window).toBeFocused()
    await expect(f.results).toHaveCount(0)
    await f.window.fill('256')
    await f.calculate.click()
    await expect(f.tool.getByRole('status').first()).toHaveText(f.t.summary.replace('{bytes}', number.format(1_000_000)))
    await expect(f.results.getByText(`${number.format(1_000_000)} B`, { exact: true })).toHaveCount(2)
    await expect(f.results.getByText(f.t.throughput, { exact: true })).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/bandwidthDelayProduct\.|tools\.bandwidth-delay-product-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const button of [f.calculate, f.button(f.w.example), f.button(f.w.clear), f.button(f.w.copy), f.button(f.w.download)]) {
        const box = (await button.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
      }
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps input and results usable on mobile and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).click()
  await f.calculate.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.results).toBeVisible()
      const rtt = (await f.rtt.boundingBox())!
      const output = (await f.results.boundingBox())!
      if (width === 390) expect(output.y).toBeGreaterThan(rtt.y + rtt.height)
      else expect(output.x).toBeGreaterThan(rtt.x + rtt.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
