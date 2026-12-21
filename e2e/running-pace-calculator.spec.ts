import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'running-pace-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/running-pace-calculator-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function toolPage(page: Page, locale: Locale = 'en') {
  const { tools, runningPace: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    distance: tool.getByRole('textbox', { name: t.distance, exact: true }),
    duration: tool.getByRole('textbox', { name: t.duration, exact: true }),
    unit: tool.getByRole('combobox', { name: t.unit, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    summary: tool.getByTestId('pace-summary'),
    table: tool.getByRole('table'),
    error: tool.getByRole('alert'),
  }
}

test('calculates pace and splits and exports the same JSON to clipboard and file', async ({ page }) => {
  const calculationRequests: string[] = []
  await page.goto(route)
  const f = toolPage(page)
  await f.button(f.workbench.example).click()
  await expect(f.distance).toBeFocused()
  await f.duration.press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  page.on('request', request => calculationRequests.push(request.url()))
  await page.keyboard.press('Enter')
  await expect(f.summary.locator('dd')).toHaveText(['4:59', '8:01', '12.0557', '7.49107'])
  await expect(f.table.getByRole('row', { name: '1 4:59 4:59', exact: true })).toBeVisible()
  await expect(f.table.getByRole('row')).toHaveCount(11)
  await expect(f.button('Previous')).toBeDisabled()
  await f.button('Next').click()
  await f.button('Next').click()
  await expect(f.table.getByRole('row', { name: '21.0975 0:29 1:45:00', exact: true })).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()
  expect(calculationRequests).toEqual([])

  await f.button(f.workbench.copy).click()
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(clipboard)
  expect(report).toMatchObject({ distance: 21.0975, unit: 'km', durationSeconds: 6300 })
  expect(report.splits).toHaveLength(22)
  expect(report.splits[21]).toEqual({ number: 22, distance: 0.0975, cumulativeDistance: 21.0975, seconds: 29, elapsedSeconds: 6300 })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('running-pace.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)

  await f.unit.selectOption('mi')
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.distance.fill('5')
  await f.duration.fill('1:00:00')
  await f.button(f.t.calculate).click()
  await expect(f.summary.locator('dd')).toHaveText(['7:27', '12:00', '8.04672', '5'])
  await expect(f.table.getByRole('row', { name: '5 12:00 1:00:00', exact: true })).toBeVisible()
})

test('focuses the invalid input, clears stale data and limits a long split plan to ten rows per page', async ({ page }) => {
  await page.goto(route)
  const f = toolPage(page)
  await f.button(f.t.calculate).click()
  await expect(f.error).toHaveText(f.t.errors.distance)
  await expect(f.distance).toBeFocused()
  await expect(f.distance).toHaveAttribute('aria-invalid', 'true')
  await expect(f.distance).toHaveAccessibleDescription(f.t.errors.distance)
  await f.distance.fill('1000')
  await f.duration.fill('1:60')
  await f.duration.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.duration)
  await expect(f.duration).toBeFocused()
  await expect(f.duration).toHaveAccessibleDescription(f.t.errors.duration)
  await f.duration.fill('0:01')
  await f.duration.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.summary.getByText(f.t.underSecond, { exact: true })).toHaveCount(2)
  await expect(f.table.getByRole('row')).toHaveCount(11)
  await expect(f.tool.getByText('Page 1 of 100', { exact: true })).toBeVisible()

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.distance).toBeFocused()
  await expect(f.distance).toHaveValue('')
  await expect(f.duration).toHaveValue('')
  await expect(f.unit).toHaveValue('km')
  await expect(f.table).toHaveCount(0)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
})

test('finds the tool in localized search and its complete category and keeps favorites and recents accessible', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('跑步配速计算器')
  await expect(card.getByRole('link', { name: '跑步配速计算器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-developer').click()
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(category => category.id === 'developer')!
  const position = developer.tools.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThanOrEqual(0)
  for (let current = 0; current < Math.floor(position / 36); current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('marathon pace chart')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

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

test('localizes input, results, errors and FAQ in all twelve languages, including Arabic RTL', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = toolPage(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(f.unit.getByRole('option')).toHaveText([f.t.unitNames.km, f.t.unitNames.mi])
    await f.button(f.workbench.example).click()
    await f.distance.fill('0')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.distance)
    await f.distance.fill(locale === 'ar' ? '٢١٫٠٩٧٥' : '21.0975')
    await f.duration.fill('1:99')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.duration)
    await f.duration.fill(locale === 'ar' ? '١:٤٥:٠٠' : '1:45:00')
    await f.button(f.t.calculate).click()
    await expect(f.duration).toHaveAttribute('dir', 'ltr')
    await expect(f.summary.locator('dt')).toHaveText([f.t.paceKm, f.t.paceMi, f.t.speedKm, f.t.speedMi])
    await expect(f.table).toHaveAccessibleName(f.t.splits.replace('{unit}', f.t.units.km))
    await expect(f.button(f.workbench.copy)).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    await expect(page.getByText(f.guide.usage[0], { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/runningPace\.|tools\.running-pace-calculator\.|workbench\.|catalogNavigation\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(pageErrors).toEqual([])
})

test('keeps the form and split table usable on mobile and desktop in light and dark themes', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = toolPage(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.calculate).click()
  await expect(f.table).toBeVisible()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      const input = (await f.distance.boundingBox())!
      const result = (await f.summary.boundingBox())!
      if (width === 390) {
        expect(input.x).toBeCloseTo(result.x, 0)
        expect(result.y).toBeGreaterThan(input.y + input.height)
      } else {
        expect(result.x).toBeGreaterThan(input.x + input.width)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
