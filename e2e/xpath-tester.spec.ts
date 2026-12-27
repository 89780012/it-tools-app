import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { xpathExample, xpathLimits } from '../src/lib/xpath-tester'

const id = 'xpath-tester'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/xpath-tester-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { xpathTester: t, tools } = JSON.parse(readFileSync(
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
    xml: textbox(t.xml), expression: textbox(t.expression), namespaces: textbox(t.namespaces),
    report: textbox(t.report), run: button(t.run), error: tool.getByRole('alert'),
    status: tool.getByRole('status').first(),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('queries a namespaced XML document by keyboard, copies, downloads and clears', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.xml).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.expression).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.namespaces).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.run).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText(f.t.nodeCount.replace('{count}', '2'))
  const expected = JSON.stringify({
    type: 'nodes', count: 2, nodes: [
      { name: 'id', value: 'BK-101', truncated: false },
      { name: 'id', value: 'BK-103', truncated: false },
    ],
  }, null, 2)
  await expect(f.report).toHaveValue(expected)
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)

  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('xpath-result.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(expected)

  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: async () => { throw new Error('Clipboard unavailable') } })
  })
  await f.button(f.w.copy).click()
  await expect(f.tool.getByText(f.w.copyError, { exact: true })).toBeVisible()

  await f.expression.fill('//book')
  await expect(f.report).toHaveCount(0)
  await f.expression.press('Enter')
  await expect(f.status).toHaveText(f.t.nodeCount.replace('{count}', '0'))
  expect(JSON.parse(await f.report.inputValue())).toEqual({ type: 'nodes', count: 0, nodes: [] })
  await f.button(f.w.clear).press('Enter')
  await expect(f.xml).toBeFocused()
  for (const field of [f.xml, f.expression, f.namespaces]) await expect(field).toHaveValue('')
  await expect(f.status).toHaveText(f.t.waiting)
  await expect(f.report).toHaveCount(0)
})

test('handles scalar results, multiple namespaces and the export boundary in the browser', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.xml.fill('<r xmlns="urn:root" xmlns:meta="urn:meta"><n meta:id="1" xml:lang="en">東京</n></r>')
  await f.namespaces.fill('r=urn:root\nattr=urn:meta')
  for (const [expression, expected] of [
    ['count(//r:n/@attr:id)', { type: 'number', value: 1 }],
    ['string(//r:n)', { type: 'string', value: '東京', truncated: false }],
    ['boolean(//r:n[@xml:lang="en"])', { type: 'boolean', value: true }],
    ['1 div 0', { type: 'number', value: 'Infinity' }],
  ] as const) {
    await f.expression.fill(expression)
    await f.run.click()
    await expect(f.status).toHaveText(f.t.scalarType.replace('{type}', f.t.types[expected.type]))
    expect(JSON.parse(await f.report.inputValue())).toEqual(expected)
  }

  const prefix = 'x'.repeat(xpathLimits.value - 1)
  await f.xml.fill(`<r><n v="${prefix}😀"/>${'<n v="short"/>'.repeat(xpathLimits.nodes)}</r>`)
  await f.expression.fill('//n/@v')
  await f.run.click()
  await expect(f.status).toHaveText(f.t.nodeCount.replace('{count}', String(xpathLimits.nodes + 1)))
  await expect(f.tool.getByText(f.t.nodeLimit.replace('{limit}', '100'), { exact: true })).toBeVisible()
  await expect(f.tool.getByText(f.t.valueLimit.replace('{limit}', '2,000'), { exact: true })).toBeVisible()
  const report = JSON.parse(await f.report.inputValue())
  expect(report.count).toBe(xpathLimits.nodes + 1)
  expect(report.nodes).toHaveLength(xpathLimits.nodes)
  expect(report.nodes[0]).toEqual({ name: 'v', value: prefix, truncated: true })
})

test('finds the tool in the complete category, searches and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('XML 路径查询')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-json-converters')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-json-converters').click()
  await expect(page.getByTestId('category-json-converters')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('xpath namespace')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(form(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.getByRole('main').locator('a[href="/tools/xml-formatter"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').press('Enter')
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

test('localizes success, field errors and the help sections in all twelve languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()

    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.xmlRequired)
    await expect(f.xml).toBeFocused()
    await expect(f.xml).toHaveAttribute('aria-invalid', 'true')
    await f.button(f.w.example).click()
    await f.xml.fill('<r>')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.xml)
    await f.xml.fill('<!DOCTYPE r><r/>')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.doctype)
    await f.xml.fill(xpathExample.xml)
    await f.expression.fill('//*[')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.invalidExpression)
    await expect(f.expression).toBeFocused()
    await f.expression.fill(xpathExample.expression)
    await f.namespaces.fill('')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.unboundPrefix)
    await f.namespaces.fill(`${xpathExample.namespaces}\n${xpathExample.namespaces}`)
    await f.run.click()
    const number = new Intl.NumberFormat(locale)
    await expect(f.error).toHaveText(f.t.errors.duplicatePrefix.replace('{line}', number.format(2)))
    await expect(f.namespaces).toBeFocused()
    await expect(f.report).toHaveCount(0)
    await f.namespaces.fill(xpathExample.namespaces)
    await f.run.click()
    await expect(f.status).toHaveText(f.t.nodeCount.replace('{count}', number.format(2)))
    await expect(f.report).toHaveValue(/BK-101/)
    for (const field of [f.xml, f.expression, f.namespaces, f.report]) await expect(field).toHaveAttribute('dir', 'ltr')

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/xpathTester\.|tools\.xpath-tester\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      if (locale === 'ar') {
        const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
        for (const control of [f.xml, f.expression, f.namespaces, f.report,
          f.run, f.button(f.w.example), f.button(f.w.clear), f.button(f.w.copy), f.button(f.w.download)]) {
          const box = (await control.boundingBox())!
          expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
        }
        const label = await f.tool.locator(`label[for="${id}-namespaces"]`).boundingBox()
        expect(label!.x + label!.width).toBeLessThanOrEqual(cat.x)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the editor and output usable in light and dark on mobile and desktop', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).click()
  await f.run.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.report).toHaveValue(/BK-103/)
      const input = (await f.xml.boundingBox())!
      const output = (await f.report.boundingBox())!
      if (width === 390) expect(output.y).toBeGreaterThan(input.y + input.height)
      else expect(output.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
