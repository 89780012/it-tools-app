import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'electricity-cost-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/electricity-cost-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, electricityCost: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, guide: tools[id], tool, button,
    devices: textbox(t.devices), days: textbox(t.days), rate: textbox(t.rate),
    calculate: button(t.calculate), report: textbox(t.report), breakdown: tool.getByText(t.breakdown, { exact: true }),
    error: tool.getByRole('alert'), status: tool.getByRole('status').first(),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('calculates an itemized estimate by keyboard, copies, downloads and clears', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.devices).toBeFocused()
  for (const field of [f.days, f.rate, f.calculate]) {
    await page.keyboard.press('Tab')
    await expect(field).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText(f.t.ready)
  for (const [metric, value] of Object.entries({ dailyKWh: '0.715', periodKWh: '21.45', periodCost: '5.3625' })) {
    await expect(f.tool.getByTestId(metric)).toHaveText(value)
  }
  await f.breakdown.press('Enter')
  const rows = f.tool.locator('details li')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Refrigerator')
  await expect(rows.last()).toContainText('0.5625')

  const json = await f.report.inputValue()
  expect(JSON.parse(json)).toMatchObject({ days: 30, ratePerKWh: '0.25', periodCost: '5.3625', devices: [
    { name: 'Refrigerator', watts: '80', minutesPerDay: 480, periodKWh: '19.2' },
    { name: 'Desk lamp', watts: '12.5', quantity: 2, periodKWh: '2.25' },
  ] })
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('electricity-cost.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(json)
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: async () => { throw new Error('Unavailable') } })
  })
  await f.button(f.w.copy).click()
  await expect(f.tool.getByText(f.w.copyError, { exact: true })).toBeVisible()

  await f.rate.fill('0')
  await expect(f.report).toHaveCount(0)
  await f.rate.press('Enter')
  await expect(f.tool.getByTestId('periodCost')).toHaveText('0')
  await f.button(f.w.clear).press('Enter')
  await expect(f.devices).toBeFocused()
  for (const field of [f.devices, f.days, f.rate]) await expect(field).toHaveValue('')
  await expect(f.status).toHaveText(f.t.waiting)
  await expect(f.report).toHaveCount(0)
})

test('discovers the tool from its full category, global search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('用电成本')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(group => group.id === 'developer')!
  const index = developer.tools.findIndex(tool => tool.id === id)
  for (let offset = 36; offset <= index; offset += 36) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('appliance electricity')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(form(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.getByRole('main').locator('a[href="/tools/unit-price-comparator"]')).toBeVisible()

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

test('shows localized errors, results and FAQ answers in all twelve languages', async ({ page }, info) => {
  const browserErrors: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = form(page, locale)
    const number = new Intl.NumberFormat(locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()

    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await expect(f.devices).toBeFocused()
    await expect(f.devices).toHaveAttribute('aria-invalid', 'true')
    await f.button(f.w.example).click()
    const sample = await f.devices.inputValue()
    await f.devices.fill(`${sample}\n\nInvalid | 10 | 1 | 1500`)
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.minutes.replace('{line}', number.format(4)).replace('{minutes}', number.format(1440)))
    await expect(f.devices).toHaveAttribute('aria-describedby', `${id}-devices-hint ${id}-error`)
    await f.devices.fill(sample)
    await f.days.fill('367')
    await f.calculate.click()
    await expect(f.days).toBeFocused()
    await expect(f.error).toHaveText(f.t.errors.days.replace('{days}', number.format(366)))
    await f.days.fill(number.format(30))
    await f.rate.fill('-1')
    await f.calculate.click()
    await expect(f.rate).toBeFocused()
    await expect(f.error).toHaveText(f.t.errors.rate.replace('{rate}', number.format(1_000_000)))
    await f.rate.fill(number.format(0.25))
    await f.calculate.click()
    await expect(f.error).toHaveCount(0)
    await expect(f.status).toHaveText(f.t.ready)
    await expect(f.tool.getByTestId('periodKWh')).toHaveText(number.format(21.45))
    await expect(f.report).toHaveValue(/"periodCost": "5\.3625"/)
    await expect(f.devices).toHaveAttribute('dir', 'auto')
    await expect(f.devices).toHaveAttribute('wrap', 'soft')
    await expect(f.devices).toHaveCSS('direction', locale === 'ar' ? 'rtl' : 'ltr')
    expect(await f.devices.evaluate(element => element.scrollWidth === element.clientWidth)).toBe(true)
    for (const field of [f.days, f.rate, f.report]) await expect(field).toHaveAttribute('dir', 'ltr')

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/electricityCost\.|tools\.electricity-cost-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await f.breakdown.press('Enter')
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const control of [f.devices, f.days, f.rate, f.calculate, f.report, f.breakdown,
        f.button(f.w.example), f.button(f.w.clear), f.button(f.w.copy), f.button(f.w.download)]) {
        const box = (await control.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(browserErrors).toEqual([])
})

test('keeps input and results usable in both themes on mobile and desktop', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).click()
  await f.calculate.click()
  await f.breakdown.press('Enter')
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.report).toHaveValue(/"periodCost": "5\.3625"/)
      const input = (await f.devices.boundingBox())!
      const output = (await f.tool.getByTestId('dailyKWh').boundingBox())!
      if (width === 390) expect(output.y).toBeGreaterThan(input.y + input.height)
      else expect(output.x).toBeGreaterThan(input.x + input.width)
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      expect(input.x + input.width).toBeLessThanOrEqual(cat.x)
      const report = (await f.report.boundingBox())!
      expect(report.x + report.width).toBeLessThanOrEqual(cat.x)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
