import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'fiscal-year-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/fiscal-year-calculator-additions/en.json')
type Core = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, fiscalYear: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Core
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    date: tool.getByRole('textbox', { name: t.date }),
    month: tool.getByRole('combobox', { name: t.startMonth }),
    output: tool.getByRole('textbox', { name: t.report }),
    calculate: button(t.calculate),
    summary: tool.getByRole('status').first(),
    error: tool.getByRole('alert'),
    active: tool.locator('li[aria-current="true"]'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('calculates a cross-year fiscal quarter, exports the report and clears the form', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.date).toBeFocused()
  await expect(f.date).toHaveValue('2027-02-15')
  await expect(f.month).toHaveValue('4')
  await f.date.press('Enter')
  await expect(f.summary).toHaveText('Fiscal quarter 4 · Fiscal month 11')
  await expect(f.active.getByText('Quarter 4', { exact: true })).toBeVisible()
  await expect(f.active.locator('time')).toHaveText(['2027-01-01', '2027-03-31'])
  const report = await f.output.inputValue()
  expect(JSON.parse(report)).toMatchObject({
    startYear: 2026, endYear: 2027, fiscalYearStart: '2026-04-01', fiscalYearEnd: '2027-03-31',
    fiscalQuarter: 4, fiscalMonth: 11,
  })
  expect(JSON.parse(report).quarters).toHaveLength(4)
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByRole('status').last()).toHaveText(f.w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('fiscal-year.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(report)

  await f.month.selectOption({ label: 'January' })
  await expect(f.output).toHaveCount(0)
  await f.calculate.press('Enter')
  await expect(f.summary).toHaveText('Fiscal quarter 1 · Fiscal month 2')
  await expect(f.active.locator('time')).toHaveText(['2027-01-01', '2027-03-31'])
  await f.button(f.w.clear).press('Enter')
  await expect(f.date).toBeFocused()
  await expect(f.date).toHaveValue('')
  await expect(f.month).toHaveValue('1')
  await expect(f.output).toHaveCount(0)
  expect(apiRequests).toEqual([])
})

test('reports impossible dates and out-of-range fiscal years and puts focus on the date', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.date.fill('2027-02-29')
  await f.calculate.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.invalidDate)
  await expect(f.date).toBeFocused()
  await expect(f.date).toHaveAttribute('aria-invalid', 'true')
  await expect(f.date).toHaveAccessibleDescription(`${f.t.format} ${f.t.errors.invalidDate}`)
  await expect(f.output).toHaveCount(0)
  await f.date.fill('9999-12-31')
  await expect(f.error).toHaveCount(0)
  await f.month.selectOption('2')
  await f.calculate.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.outsideRange)
  await expect(f.output).toHaveCount(0)
  await f.month.selectOption('1')
  await f.calculate.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.active.locator('time')).toHaveText(['9999-10-01', '9999-12-31'])
})

test('is discoverable in the time catalog, global keyboard search, favorites and recent views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-time')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-time').click()
  await expect(page.getByTestId('category-time')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card).toBeVisible()
  await page.getByTestId('tool-search').fill('会计年度')
  await expect(card.getByRole('link', { name: '财年与财季计算器' })).toHaveAttribute('href', '/zh' + route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('会计年度')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: /财年与财季计算器/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === '/zh' + route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', '/zh' + route)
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
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + route)
})

test('shows localized controls, results, errors and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    await expect(f.date).toHaveAttribute('dir', 'ltr')
    await expect(f.month.getByRole('option')).toHaveCount(12)
    await f.calculate.press('Enter')
    await expect(f.error).toHaveText(f.t.errors.invalidDate)
    await f.button(f.w.example).click()
    await f.calculate.press('Enter')
    const numbers = new Intl.NumberFormat(locale)
    const months = new Intl.DateTimeFormat(locale, { month: 'long', calendar: 'gregory', timeZone: 'UTC' })
    await expect(f.month.locator('option:checked')).toHaveText(months.format(new Date(Date.UTC(2000, 3, 1))))
    await expect(f.summary).toHaveText(f.t.summary.replace('{quarter}', numbers.format(4)).replace('{month}', numbers.format(11)))
    await expect(f.active.locator('time')).toHaveText(['2027-01-01', '2027-03-31'])
    await expect(f.active.locator('time').first().locator('..')).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = page.getByRole('button', { name: f.guide.faq[0].question, exact: true })
    await expect(faq).toHaveAttribute('aria-expanded', 'false')
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(f.guide.faq[0].answer, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['zh', 'ar', 'hi'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      const dock = (await cat.boundingBox())!
      for (const locator of [f.active, f.date, f.month, f.output]) {
        const bounds = (await locator.boundingBox())!
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(dock.x)
      }
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('fits a 320px phone and a desktop in light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await f.calculate.press('Enter')
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      const input = (await f.date.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 320) expect(output.y).toBeGreaterThan(input.y + input.height)
      else expect(output.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
