import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'polygon-area-calculator'
const route = `/tools/${id}`
const example = '0,0\n6,0\n6,2\n2,2\n2,5\n0,5\n0,0'
type Messages = typeof import('../src/i18n/messages/polygon-area-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, polygonArea: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, guide: tools[id], tool, button, calculate: button(t.calculate),
    input: tool.getByRole('textbox', { name: t.source, exact: true }),
    status: tool.getByRole('status').first(), error: tool.getByRole('alert'), canvas: tool.locator('canvas'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('calculates by keyboard, draws the concave outline, exports JSON and clears stale results', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue(example)
  await page.keyboard.press('Tab')
  await expect(f.calculate).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText('6 vertices · Counterclockwise')
  await expect(f.tool.locator('dd').first()).toHaveText('18')
  await expect(f.tool.locator('dd').nth(1)).toHaveText('22')
  await expect.poll(() => f.canvas.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    return pixels.some((channel, index) => index % 4 === 3 && channel > 0)
  })).toBe(true)

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const report = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(report)).toEqual({
    vertices: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 5 }, { x: 0, y: 5 }],
    vertexCount: 6, area: '18', perimeter: 22, centroid: { x: 7 / 3, y: 11 / 6 }, orientation: 'counterclockwise',
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('polygon-measurements.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(report)
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copyError, { exact: true })).toBeVisible()

  await f.input.fill('0,0\n\n4,4\n0,4\n4,0')
  await expect(f.button(f.w.download)).toHaveCount(0)
  await f.calculate.press('Enter')
  await expect(f.error).toHaveText('The edges starting on lines 1 and 4 cross, touch or overlap.')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveAttribute('aria-invalid', 'true')
  await expect(f.input).toHaveAttribute('aria-describedby', `${id}-source-hint ${id}-error`)
  await expect(f.canvas).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.input).toBeFocused()
  await expect(f.input).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.waiting)
})

test('finds the tool by localized catalog search, complete category, keyboard search and saved views', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  const search = page.getByTestId('tool-search')
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('鞋带公式')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  await expect(search).toBeEditable()
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.click()
  const preview = developer.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const pageForTool = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < pageForTool; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('planar polygon centroid')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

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

test('runs in all 12 languages on narrow screens and opens a localized FAQ answer', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 320, height: 844 })
  for (const locale of locales) {
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.tooFew)
    await expect(f.input).toBeFocused()
    await f.button(f.w.example).click()
    await expect(f.input).toHaveValue(example)
    await expect(f.input).toHaveCSS('direction', 'ltr')
    expect(await f.input.evaluate(input => input.scrollHeight <= input.clientHeight)).toBe(true)
    await f.calculate.click()
    await expect(f.error).toHaveCount(0)
    await expect(f.status).toContainText(f.t.counterclockwise)
    await expect(f.tool.locator('dd').first()).toHaveText('18')
    await expect(f.tool.getByRole('group', { name: f.t.report, exact: true })).toBeVisible()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[2]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/polygonArea\.|tools\.polygon-area-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)

    const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
    for (const control of [f.calculate, f.button(f.w.example), f.button(f.w.clear), f.button(f.w.copy), f.button(f.w.download)]) {
      const box = (await control.boundingBox())!
      expect(box.x + box.width, `${locale}: ${await control.innerText()}`).toBeLessThanOrEqual(cat.x)
    }
    if (locale === 'ar') {
      const resultHeading = (await f.tool.getByText(f.w.result, { exact: true }).boundingBox())!
      expect(resultHeading.x + resultHeading.width).toBeLessThanOrEqual(cat.x)
    }
    if (locale === 'ar' || locale === 'hi' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-320px.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('switches light and dark themes on phone and desktop with a stable result', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.calculate.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.status).toContainText(f.t.counterclockwise)
      const input = (await f.input.boundingBox())!
      const result = (await f.status.boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(input.y + input.height)
      else expect(result.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
