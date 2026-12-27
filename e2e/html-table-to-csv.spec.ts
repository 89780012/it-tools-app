import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'html-table-to-csv'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/html-table-to-csv-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, htmlTableToCsv: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    t, w, tool, guide: tools[id],
    source: tool.getByRole('textbox', { name: t.html, exact: true }),
    table: tool.getByRole('textbox', { name: t.table, exact: true }),
    output: tool.getByRole('textbox', { name: t.csv, exact: true }),
    protect: tool.getByRole('checkbox', { name: t.protect }),
    convert: tool.getByRole('button', { name: t.convert, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('converts inert HTML by keyboard and copies or downloads the whole CSV', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const requests: string[] = []
  await page.route('https://fixture.invalid/**', request => {
    requests.push(request.url())
    return request.abort()
  })
  const dialogs: string[] = []
  page.on('dialog', dialog => { dialogs.push(dialog.message()); void dialog.dismiss() })
  await page.evaluate(() => {
    customElements.define('table-test-probe', class extends HTMLElement {
      constructor() {
        super()
        document.documentElement.dataset.tableProbe = 'upgraded'
      }
    })
  })
  await f.source.fill(`<table><tr><th colspan="2">Name &amp; note</th></tr><tr>
    <td>A, "B"<script>alert('script')</script><img src="https://fixture.invalid/pixel" onerror="alert('image')"></td>
    <td>=1+2<iframe src="https://fixture.invalid/frame"></iframe><table-test-probe></table-test-probe>
    <table><tr><td>Nested</td></tr></table></td></tr></table>`)
  await f.source.press('Tab')
  await expect(f.table).toBeFocused()
  await f.table.press('Tab')
  await expect(f.protect).toBeFocused()
  await f.protect.press('Tab')
  await expect(f.convert).toBeFocused()
  await page.keyboard.press('Enter')
  const expected = `"Name & note",""\r\n"A, ""B""","'=1+2"`
  await expect(f.output).toHaveValue(expected.replace(/\r/g, ''))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '')).toBe(expected.replace(/\r/g, ''))
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('html-table.csv')
  expect(readFileSync(await download.path(), 'utf8')).toBe(expected)
  await expect(page.locator('table-test-probe, [src^="https://fixture.invalid/"]')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-table-probe', 'upgraded')
  expect(dialogs).toEqual([])
  expect(requests).toEqual([])

  await f.protect.uncheck()
  await expect(f.output).toHaveCount(0)
  await f.convert.click()
  await expect(f.output).toHaveValue(/,"=1\+2"$/)
})

test('reports invalid source and invalid table number, switches tables and clears all fields', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.convert.click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.source).toBeFocused()
  await f.source.fill('<p>No table here</p>')
  await f.convert.click()
  await expect(f.error).toHaveText(f.t.errors.noTable)
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAttribute('aria-describedby', `${id}-html-hint ${id}-html-error`)

  await f.button(f.w.example).click()
  await f.table.fill('3')
  await f.convert.click()
  await expect(f.error).toHaveText(f.t.errors.tableNumber.replace('{count}', '2'))
  await expect(f.table).toBeFocused()
  await expect(f.output).toHaveCount(0)
  await f.table.fill('2')
  await f.convert.click()
  await expect(f.output).toHaveValue('"Warehouse","Region"\n"A01","East"')
  await f.protect.uncheck()
  await f.button(f.w.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.table).toHaveValue('1')
  await expect(f.protect).toBeChecked()
  await expect(f.output).toHaveCount(0)
  await expect(f.error).toHaveCount(0)
})

test('discovers the converter through search, the full category, favorites and recent tools', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('网页表格导出')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const frontend = sidebar.getByTestId('sidebar-category-frontend')
  await frontend.click()
  await expect(frontend.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'frontend')!
  const position = category.tools.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThanOrEqual(0)
  for (let current = 0; current < Math.floor(position / 36); current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('rowspan colspan')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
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
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('localizes successful conversion, errors and FAQ in all twelve languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.table).toHaveAttribute('dir', 'ltr')
    await f.convert.click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.w.example).click()
    await f.convert.click()
    const format = new Intl.NumberFormat(locale)
    const summary = f.t.summary.replace('{table}', format.format(1)).replace('{count}', format.format(2))
      .replace('{rows}', format.format(4)).replace('{columns}', format.format(3))
    await expect(f.tool.getByText(summary, { exact: true })).toBeVisible()
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveValue(/^"Item","Stock",""\n/)

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/htmlTableToCsv\.|tools\.html-table-to-csv\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const button of [f.convert, f.button(f.w.example), f.button(f.w.clear), f.button(f.w.copy), f.button(f.w.download)]) {
        const bounds = (await button.boundingBox())!
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(cat.x)
      }
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('stacks panels on mobile and fits both color themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.convert.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      const source = (await f.source.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 390) expect(output.y).toBeGreaterThan(source.y + source.height)
      else expect(output.x).toBeGreaterThan(source.x + source.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
