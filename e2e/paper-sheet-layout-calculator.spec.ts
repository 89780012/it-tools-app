import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'paper-sheet-layout-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/paper-sheet-layout-calculator-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function fields(page: Page, locale: Locale = 'en') {
  const { tools, paperSheetLayout: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench: shared } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, shared, guide: tools[id],
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    field: (key: keyof typeof t.fields) => tool.getByRole('textbox', { name: t.fields[key], exact: true }),
    table: tool.getByRole('table', { name: t.comparison, exact: true }),
    summary: tool.getByTestId('sheet-summary'),
    preview: tool.getByTestId('sheet-preview'),
    error: tool.getByRole('alert'),
  }
}

test('compares layout grids, previews the better orientation, and exports the same report to clipboard and file', async ({ page }) => {
  await page.goto(route)
  const f = fields(page)
  await expect(f.summary).toHaveText(f.t.empty)
  await f.button(f.shared.example).click()
  await expect(f.field('sheetWidth')).toBeFocused()
  await f.field('gap').press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.table.getByRole('row', { name: 'Original 2 5 10' })).toBeVisible()
  await expect(f.table.getByRole('row', { name: 'Rotated 90° 4 3 12' })).toBeVisible()
  await expect(f.preview.locator('.grid > div')).toHaveCount(12)
  await f.button(f.shared.copy).click()
  await expect(f.tool.getByText(f.shared.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard)).toEqual({
    sheetWidthMm: 210, sheetHeightMm: 297, pieceWidthMm: 70, pieceHeightMm: 45, marginMm: 8, gapMm: 3,
    original: { columns: 2, rows: 5, count: 10 }, rotated: { columns: 4, rows: 3, count: 12 },
    bestOrientation: 'rotated',
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.shared.download).click()])
  expect(download.suggestedFilename()).toBe('paper-sheet-layout.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
  await f.button(f.shared.clear).press('Enter')
  await expect(f.field('sheetWidth')).toBeFocused()
  for (const name of Object.keys(f.t.fields) as Array<keyof typeof f.t.fields>) {
    await expect(f.field(name)).toHaveValue('')
  }
  await expect(f.table).toHaveCount(0)
  await expect(f.button(f.shared.download)).toHaveCount(0)
})

test('validates required fields and margins, and handles no-fit and very large results', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(route)
  const f = fields(page)
  const calculate = f.button(f.t.calculate)
  await calculate.click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.field('sheetWidth')).toHaveAttribute('aria-invalid', 'true')
  await expect(f.field('sheetWidth')).toBeFocused()
  await f.button(f.shared.example).click()
  await f.field('margin').fill('105')
  await calculate.click()
  await expect(f.error).toHaveText(f.t.errors.marginTooLarge)
  await expect(f.field('margin')).toBeFocused()
  await expect(f.field('margin')).toHaveAccessibleDescription(f.t.errors.marginTooLarge)
  await f.field('margin').fill('0')
  await f.field('pieceWidth').fill('5001')
  await calculate.click()
  await expect(f.error).toHaveText(f.t.errors.dimension.replace('{max}', '5,000'))
  await f.field('pieceWidth').fill('5000')
  await calculate.click()
  await expect(f.error).toHaveCount(0)
  await expect(f.summary).toHaveText(f.t.noFit)
  await expect(f.button(f.shared.copy)).toBeVisible()
  await expect(f.preview).toHaveCount(0)
  await f.field('pieceWidth').fill('0,01')
  await expect(f.button(f.shared.copy)).toHaveCount(0)
  await f.field('pieceHeight').fill('0.01')
  await f.field('gap').fill('0')
  await calculate.click()
  await expect(f.table.getByRole('row', { name: 'Original 21,000 29,700 623,700,000' })).toBeVisible()
  await expect(f.preview).toHaveCount(0)
  await expect(f.tool.getByText(f.t.previewLimit.replace('{limit}', '100'))).toBeVisible()
  expect(errors).toEqual([])
})

test('finds the calculator through localized search, its complete category, favorites and history', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  const search = page.getByTestId('tool-search')
  await page.goto('/zh')
  await search.fill('纸张排版计算器')
  await expect(card.getByRole('link', { name: '纸张排版计算器' })).toHaveAttribute('href', `/zh${route}`)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-developer').click()
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(category => category.id === 'developer')!
  const index = developer.tools.findIndex(tool => tool.id === id)
  expect(index).toBeGreaterThanOrEqual(0)
  for (let pageIndex = 0; pageIndex < Math.floor(index / 36); pageIndex++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('imposition print yield')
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

test('localizes controls, errors and expandable FAQ in all 12 languages, including Arabic RTL', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = fields(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.button(f.shared.example).click()
    await f.field('margin').fill(locale === 'ar' ? '١٠٥' : '105')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.marginTooLarge)
    await f.field('margin').fill(locale === 'ar' ? '٨٫٠' : '8')
    await f.button(f.t.calculate).click()
    const count = new Intl.NumberFormat(locale).format(12)
    await expect(f.summary).toHaveText(f.t.best.replace('{orientation}', f.t.rotated).replace('{count}', count))
    await expect(f.field('margin')).toHaveAttribute('dir', 'ltr')
    await expect(f.button(f.shared.copy)).toBeVisible()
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
    await expect(f.tool).not.toContainText(/paperSheetLayout\.|tools\.paper-sheet-layout-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
})

test('keeps the input, result and preview usable on mobile and desktop in both themes', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = fields(page)
  await f.button(f.shared.example).click()
  await f.button(f.t.calculate).click()
  await expect(f.preview).toBeVisible()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      const input = (await f.field('sheetWidth').boundingBox())!
      const result = (await f.table.boundingBox())!
      if (width === 390) {
        expect(input.x).toBeCloseTo(result.x, 0)
        expect(result.y).toBeGreaterThan(input.y + input.height)
      } else {
        expect(result.x).toBeGreaterThan(input.x + input.width)
      }
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
