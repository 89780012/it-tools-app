import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'fixed-width-to-csv'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/fixed-width-to-csv-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, fixedWidthToCsv: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    t, guide: tools[id], workbench, tool,
    layout: tool.getByRole('textbox', { name: t.layout, exact: true }),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    output: tool.getByRole('textbox', { name: t.csv, exact: true }),
    trim: tool.getByRole('checkbox', { name: t.trimPadding, exact: true }),
    error: tool.getByRole('alert'),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('splits Unicode text and exports quoted CSV without sending requests', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.layout.fill('Name: 3\nQty: 4\nLot: 4')
  await f.source.fill('漢😀 0012B,7 \n🚲e\u03010003A"12\n')
  await f.source.press('Tab')
  await expect(f.trim).toBeFocused()
  await f.trim.press('Tab')
  await expect(f.button(f.t.convert)).toBeFocused()
  await page.keyboard.press('Enter')
  const csv = '"Name","Qty","Lot"\r\n"漢😀","0012","B,7"\r\n"🚲e\u0301","0003","A""12"'
  await expect(f.output).toHaveValue(csv.replaceAll('\r\n', '\n'))
  await expect(f.tool.getByText('Records: 2 · Columns: 3', { exact: true })).toBeVisible()

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard.replaceAll('\r\n', '\n')).toBe(csv.replaceAll('\r\n', '\n'))
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('fixed-width.csv')
  expect(readFileSync(await download.path(), 'utf8')).toBe(csv)

  await f.trim.press('Space')
  await expect(f.trim).not.toBeChecked()
  await expect(f.output).toHaveCount(0)
  await f.button(f.t.convert).click()
  await expect(f.output).toHaveValue('"Name","Qty","Lot"\n"漢😀 ","0012","B,7 "\n"🚲e\u0301","0003","A""12"')
  expect(dataRequests).toEqual([])
})

test('associates errors with the correct field, retires stale output and clears input', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.t.convert).click()
  await expect(f.error).toHaveText(f.t.errors.layout.required)
  await expect(f.layout).toBeFocused()
  await expect(f.layout).toHaveAttribute('aria-invalid', 'true')
  await expect(f.layout).toHaveAccessibleDescription(`${f.t.layoutHint} ${f.t.errors.layout.required}`)
  await f.layout.fill('SKU: 3\n\nSKU : 2')
  await f.button(f.t.convert).click()
  await expect(f.error).toHaveText(f.t.errors.layout.duplicate.replace('{line}', '3'))

  await f.button(f.workbench.example).click()
  await expect(f.layout).toBeFocused()
  await f.button(f.t.convert).click()
  await expect(f.output).toHaveValue(/SKU-014/)
  await f.source.fill('SKU-014     0012R,42    \n\nSKU-560     0003A07     ')
  await expect(f.output).toHaveCount(0)
  await f.button(f.t.convert).click()
  const wrongWidth = f.t.errors.source.width.replace('{line}', '2').replace('{actual}', '0').replace('{expected}', '24')
  await expect(f.error).toHaveText(wrongWidth)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAccessibleDescription(`${f.t.sourceHint} ${wrongWidth}`)
  await expect(f.button(f.workbench.download)).toHaveCount(0)

  await f.trim.uncheck()
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.layout).toBeFocused()
  await expect(f.layout).toHaveValue('')
  await expect(f.source).toHaveValue('')
  await expect(f.trim).toBeChecked()
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('finds the tool in the complete category and in localized and keyboard search', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('定长文本')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-json-converters')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/json-to-csv')
  await expect(preview.filter({ hasText: 'Fixed-Width Text to CSV' })).toHaveCount(0)
  await sidebar.getByTestId('sidebar-browse-json-converters').click()
  await expect(page.getByTestId('category-json-converters')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('positional records csv')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/csv-table-editor"]')).toBeVisible()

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

test('renders localized controls, results and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = controls(page, locale)
    const number = new Intl.NumberFormat(locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')

    await f.button(f.t.convert).click()
    await expect(f.error).toHaveText(f.t.errors.layout.required)
    await f.button(f.workbench.example).click()
    await f.button(f.t.convert).click()
    await expect(f.tool.getByText(f.t.summary.replace('{rows}', number.format(3)).replace('{columns}', number.format(3)), { exact: true })).toBeVisible()
    for (const field of [f.layout, f.source, f.output]) await expect(field).toHaveAttribute('dir', 'ltr')
    await expect(f.button(f.workbench.copy)).toBeEnabled()
    await expect(f.button(f.workbench.download)).toBeEnabled()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(f.tool).not.toContainText(/fixedWidthToCsv\.|tools\.fixed-width-to-csv\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('switches themes on desktop and mobile and keeps wide records inside their input', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.convert).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 320, height: 844 })
  await f.layout.fill('Full: 4096')
  await f.source.fill('X'.repeat(4096))
  await f.button(f.t.convert).click()
  await expect(f.output).toBeVisible()
  for (const field of [f.source, f.output]) {
    expect(await field.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})
