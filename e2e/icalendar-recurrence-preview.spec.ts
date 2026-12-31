import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'icalendar-recurrence-preview'
const route = `/tools/${id}`
const example = 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=6'
const monthEnds = '2026-01-31\n2026-02-28\n2026-03-31\n2026-04-30\n2026-05-31\n2026-06-30\n'
type Messages = typeof import('../src/i18n/messages/icalendar-recurrence-preview-additions/en.json')
type Core = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, icalendarRecurrence: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Core
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const field = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id], start: field(t.start), rule: field(t.rule), limit: field(t.limit),
    output: field(t.dates), preview: button(t.preview), status: tool.getByRole('status').first(), error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('previews actual month ends, copies and saves the dates, and clears stale results', async ({ page }) => {
  const apiCalls: string[] = []
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) apiCalls.push(pathname)
  })
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.start).toBeFocused()
  await expect(f.start).toHaveValue('2026-01-31')
  await expect(f.rule).toHaveValue(example)
  await f.start.press('Enter')
  await expect(f.status).toHaveText('Dates shown: 6')
  await expect(f.output).toHaveValue(monthEnds)
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByRole('status').last()).toHaveText(f.w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(monthEnds)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('recurrence-dates.txt')
  expect(readFileSync(await download.path(), 'utf8')).toBe(monthEnds)

  await f.limit.fill('2')
  await expect(f.output).toHaveCount(0)
  await f.preview.click()
  await expect(f.output).toHaveValue('2026-01-31\n2026-02-28\n')
  await expect(f.status).toContainText(f.t.end.preview)
  await f.button(f.w.clear).press('Enter')
  await expect(f.start).toBeFocused()
  await expect(f.start).toHaveValue('')
  await expect(f.rule).toHaveValue('')
  await expect(f.limit).toHaveValue('20')
  await expect(f.output).toHaveCount(0)
  expect(apiCalls).toEqual([])
})

test('identifies the invalid field and previews an inclusive weekly end date after correction', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.start.fill('2026-02-29')
  await f.preview.click()
  await expect(f.error).toHaveText(f.t.errors.date)
  await expect(f.start).toBeFocused()
  await expect(f.start).toHaveAttribute('aria-invalid', 'true')
  await f.start.fill('2026-01-05')
  await f.limit.fill('101')
  await f.preview.click()
  await expect(f.error).toHaveText(f.t.errors.limit)
  await expect(f.limit).toBeFocused()
  await f.limit.fill('3')
  await f.rule.fill('FREQ=WEEKLY;BYDAY=WE;UNTIL=20260112')
  await f.preview.click()
  await expect(f.error).toHaveText(f.t.errors.startMismatch)
  await expect(f.rule).toBeFocused()
  await expect(f.rule).toHaveAccessibleDescription(`${f.t.ruleHint} ${f.t.errors.startMismatch}`)
  await expect(f.output).toHaveCount(0)
  await f.rule.fill('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20260112')
  await expect(f.error).toHaveCount(0)
  await f.preview.click()
  await expect(f.status).toHaveText('Dates shown: 3')
  await expect(f.output).toHaveValue('2026-01-05\n2026-01-07\n2026-01-12\n')
})

test('finds the tool by keyword, complete time category, global search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-time')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-time').click()
  await expect(page.getByTestId('category-time')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card).toBeVisible()
  await page.getByTestId('tool-search').fill('周期日程')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('周期日程')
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

test('localizes the form, statuses, errors and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      await expect(page.locator(selector)).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    }
    await expect(f.status).toHaveText(f.t.waiting)
    await f.button(f.w.example).click()
    await f.rule.fill('FREQ=HOURLY')
    await f.preview.click()
    await expect(f.error).toHaveText(f.t.errors.unsupported)
    await f.rule.fill('FREQ=WEEKLY;BYDAY=1TH')
    await f.preview.click()
    await expect(f.error).toHaveText(f.t.errors.weekdays)
    await f.rule.fill('FREQ=MONTHLY;BYMONTHDAY=0')
    await f.preview.click()
    await expect(f.error).toHaveText(f.t.errors.monthDays)
    await f.rule.fill(example)
    await f.preview.click()
    await expect(f.status).toHaveText(f.t.summary.replace('{count}', new Intl.NumberFormat(locale).format(6)))
    await expect(f.output).toHaveValue(monthEnds)
    await expect(f.button(f.w.copy)).toBeEnabled()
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
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      const dock = (await cat.boundingBox())!
      for (const field of [f.start, f.rule, f.limit, f.output]) {
        await expect(field).toHaveCSS('direction', 'ltr')
        const bounds = (await field.boundingBox())!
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
  await f.preview.press('Enter')
  await page.setViewportSize({ width: 680, height: 360 })
  const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
  const dock = (await cat.boundingBox())!
  for (const field of [f.start, f.rule, f.output]) {
    const bounds = (await field.boundingBox())!
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(dock.x)
  }
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    if (width === 320) {
      const exampleFaq = f.guide.faq.at(-1)!
      await page.getByRole('button', { name: exampleFaq.question, exact: true }).press('Enter')
      const answer = page.getByText(exampleFaq.answer, { exact: true })
      await expect(answer).toBeVisible()
      expect(await answer.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    }
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toHaveValue(monthEnds)
      const input = (await f.start.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 320) expect(output.y).toBeGreaterThan(input.y + input.height)
      else expect(output.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
