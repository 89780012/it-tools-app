import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales, type Locale } from '../src/i18n/config'

const id = 'csv-diff'
const route = `/tools/${id}`
const exampleReport = {
  columns: ['sku', 'warehouse', 'stock'],
  keyColumns: ['sku', 'warehouse'],
  added: [{ key: ['004', 'East'], values: ['004', 'East', '5'] }],
  removed: [{ key: ['002', 'East'], values: ['002', 'East', '3'] }],
  changed: [{ key: ['001', 'East'], cells: [{ columnIndex: 2, before: '12', after: '16' }] }],
  unchanged: 2,
}

type Messages = typeof import('../src/i18n/messages/csv-diff-additions/en.json')
function labels(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const core = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Record<string, string> }
  return { guide: messages.tools[id], t: messages.csvDiff, w: core.workbench }
}

function fields(page: Page, locale: Locale) {
  const { t, w } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    tool, button, before: textbox(t.before), after: textbox(t.after), report: textbox(t.report),
    read: button(t.read), compare: button(t.compare), example: button(w.example), clear: button(w.clear),
    keyColumns: tool.getByRole('group', { name: t.keyColumns }),
    preview: tool.getByRole('combobox', { name: t.preview }),
  }
}

test('finds the tool, validates keys and exports record and cell differences', async ({ page }) => {
  const { t, w, guide } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByTestId('tool-search').fill('CSV Snapshot Diff')
  await page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', route)
  const f = fields(page, 'en')
  const alert = f.tool.getByRole('alert')
  await f.read.press('Enter')
  await expect(alert).toHaveText(t.errors.empty)
  await expect(f.before).toBeFocused()
  await expect(f.before).toHaveAttribute('aria-invalid', 'true')
  await f.example.click()
  await expect(f.before).toBeFocused()
  await f.read.press('Enter')
  await expect(f.keyColumns).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.tool.getByRole('checkbox', { name: 'sku' })).toBeFocused()
  await f.compare.press('Enter')
  await expect(alert).toHaveText('Earlier snapshot uses the same key for data records 1 and 2. Correct the data or choose additional key columns.')
  await expect(f.keyColumns).toBeFocused()
  await expect(f.report).toHaveCount(0)

  await f.tool.getByRole('checkbox', { name: 'warehouse' }).press('Space')
  await f.compare.press('Enter')
  await expect(f.tool.getByRole('status').first()).toBeFocused()
  const changed = f.tool.getByRole('list', { name: t.changed, exact: true })
  await expect(changed).toContainText('stock')
  await expect(changed).toContainText('Before "12"')
  await expect(changed).toContainText('After "16"')
  await f.preview.selectOption('added')
  await expect(f.tool.getByRole('list', { name: t.added, exact: true })).toContainText('["004","East"]')
  await f.preview.selectOption('removed')
  await expect(f.tool.getByRole('list', { name: t.removed, exact: true })).toContainText('["002","East"]')
  expect(JSON.parse(await f.report.inputValue())).toEqual(exampleReport)
  await f.button(w.copy).click()
  await expect(f.tool.getByText(w.copied, { exact: true })).toBeVisible()
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(exampleReport)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(w.download).click()])
  expect(download.suggestedFilename()).toBe('csv-diff.json')
  expect(JSON.parse(readFileSync((await download.path())!, 'utf8'))).toEqual(exampleReport)

  await f.after.fill('sku,region,stock\n001,East,12')
  await expect(f.report).toHaveCount(0)
  await f.read.click()
  await expect(alert).toHaveText(t.errors.headers)
  await expect(f.after).toBeFocused()
  await expect(f.after).toHaveAttribute('aria-invalid', 'true')
  await f.clear.click()
  await expect(f.before).toHaveValue('')
  await expect(f.after).toHaveValue('')
  await expect(f.before).toBeFocused()
  await expect(alert).toHaveCount(0)
  expect(errors).toEqual([])
})

test('exports all records when the browser preview is limited', async ({ page }) => {
  const { t, w } = labels('en')
  await page.goto(route)
  const f = fields(page, 'en')
  const note = 'value-'.repeat(14)
  await f.before.fill('id\tnote')
  await f.after.fill(['id\tnote', ...Array.from({ length: 1000 }, (_, index) => `${index}\t${note}`)].join('\n'))
  await f.tool.getByRole('combobox', { name: t.delimiter }).selectOption({ label: t.tab })
  await f.read.click()
  await f.compare.click()
  await expect(f.tool.getByRole('list', { name: t.added, exact: true }).getByRole('listitem')).toHaveCount(10)
  await expect(f.tool.getByText('Showing the first 10 of 1,000 records. The JSON report includes all of them.')).toBeVisible()
  await expect(f.report).toHaveCount(0)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(w.download).click()])
  const { added } = JSON.parse(readFileSync((await download.path())!, 'utf8'))
  expect(added).toHaveLength(1000)
  expect(added.at(-1)).toEqual({ key: ['999'], values: ['999', note] })
})

test('category, global search, favorites and recent history link to the tool', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('category-json-converters').click()
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', route)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('CSV Snapshot Diff')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByTestId('tool-page-favorite').click()
  await expect(page.getByTestId('tool-page-favorite')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('renders all 12 languages with localized controls, errors, FAQ and narrow-screen RTL', async ({ page }, info) => {
  for (const locale of locales) {
    const { guide, t } = labels(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${prefix}${route}`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)
    await expect(page.getByRole('heading', { level: 1, name: guide.name, exact: true })).toBeVisible()
    const f = fields(page, locale)
    await f.read.click()
    await expect(f.tool.getByRole('alert')).toHaveText(t.errors.empty)
    await f.example.click()
    await f.read.click()
    await f.tool.getByRole('checkbox', { name: 'warehouse' }).check()
    await f.compare.click()
    expect(JSON.parse(await f.report.inputValue())).toEqual(exampleReport)
    await expect(f.before).toHaveAttribute('dir', 'ltr')
    await expect(f.report).toHaveAttribute('dir', 'ltr')
    await expect(f.tool).not.toContainText(/csvDiff\.|tools\.csv-diff\./)
    const faq = guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
})

test('combines desktop and mobile sizes with both color themes', async ({ page }, info) => {
  await page.goto(route)
  const f = fields(page, 'en')
  await f.example.click()
  await f.read.click()
  await f.tool.getByRole('checkbox', { name: 'warehouse' }).check()
  await f.compare.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.report).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
