import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'timesheet-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/timesheet-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, timesheet: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    t, guide: tools[id], workbench, tool,
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    net: tool.getByTestId('net-work-time'),
    error: tool.getByRole('alert'),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('deducts breaks, shows overnight dates and exports the same CSV by both actions', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.source.fill('2026-12-22,02:15,03:16,0\n2026-12-21,22:00,02:15,30')
  await f.source.press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.net).toHaveText('4 hr 46 min')
  await expect(f.tool.getByText('4.77 hours in decimal form')).toBeVisible()
  const rows = f.tool.getByRole('table', { name: 'Shift details (2)' }).getByRole('row')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(2).getByRole('cell').nth(1)).toHaveText('2026-12-22 02:15', { useInnerText: true })

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const csv = [
    'start_date,start_time,end_date,end_time,break_minutes,net_minutes,net_hours',
    '2026-12-22,02:15,2026-12-22,03:16,0,61,1.02',
    '2026-12-21,22:00,2026-12-22,02:15,30,225,3.75',
  ].join('\r\n')
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard.replace(/\r\n/g, '\n')).toBe(csv.replace(/\r\n/g, '\n'))
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('timesheet.csv')
  expect(readFileSync(await download.path(), 'utf8')).toBe(csv)
  expect(dataRequests).toEqual([])
})

test('reports overlapping overnight records and clears previous results and validation state', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await f.button(f.t.calculate).click()
  await expect(f.net).toHaveText('21 hr 45 min')
  await f.source.fill('2026-12-22,00:00,00:30,0\n\n2026-12-21,23:55,00:10,0')
  await expect(f.net).toHaveCount(0)
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.button(f.t.calculate).click()
  const error = f.t.errors.overlap.replace('{line}', '1').replace('{other}', '3')
  await expect(f.error).toHaveText(error)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} 2026-12-21,09:00,17:30,30 ${error}`)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.source).not.toHaveAttribute('aria-invalid')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('is discoverable through the time category, localized search, favorites and recent history', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('打卡记录')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const timeCategory = sidebar.getByTestId('sidebar-category-time')
  await timeCategory.click()
  await expect(timeCategory.locator('..').locator('a[href*="/tools/"]').first())
    .toHaveAttribute('href', '/tools/time-converter')
  await sidebar.getByTestId('sidebar-browse-time').click()
  await expect(page.getByTestId('category-time')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await page.getByTestId('tool-search').fill('unpaid breaks')
  await expect(card).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('timecard')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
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

test('localizes the form, errors, export, metadata and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const number = new Intl.NumberFormat(locale)
    const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://www.toolkitpub.com${path}`)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} 2026-12-21,09:00,17:30,30`)

    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await f.source.fill('\n2026-12-21,08:00,08:10,11')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.breakMinutes.replace('{line}', number.format(2)))
    await f.button(f.workbench.example).click()
    await f.button(f.t.calculate).click()
    await expect(f.tool.getByText(f.t.decimalHours.replace('{hours}', decimal.format(21.75)), { exact: true })).toBeVisible()
    const shifts = f.tool.getByRole('table', { name: f.t.shifts.replace('{count}', number.format(3)) })
    await expect(shifts.getByRole('row')).toHaveCount(4)
    await expect(shifts.getByRole('columnheader', { name: f.t.breakMinutes })).toBeVisible()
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
    await expect(page.locator('main')).not.toContainText(/timesheet\.|tools\.timesheet-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      expect(await f.source.evaluate(input => input.scrollWidth <= input.clientWidth + 1)).toBe(true)
      await expect(f.net).toBeInViewport({ ratio: 1 })
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      await expect(cat).toBeVisible()
      const summary = (await f.tool.getByRole('status').filter({ has: page.getByTestId('net-work-time') }).boundingBox())!
      const catBox = (await cat.boundingBox())!
      expect(summary.y + summary.height <= catBox.y || summary.x + summary.width <= catBox.x).toBe(true)
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('fits the form, totals and shift table in both themes on desktop and mobile', async ({ page }, info) => {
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
      await expect(f.net).toHaveText('21 hr 45 min')
      await expect(f.button(f.workbench.download)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
