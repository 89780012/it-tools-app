import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'source-map-lookup'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/source-map-lookup-additions/en.json')
type WorkbenchMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, sourceMapLookup: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as WorkbenchMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id], map: textbox(t.map), line: textbox(t.line), column: textbox(t.column),
    open: button(t.open), file: tool.locator('input[type=file]'), lookup: button(t.lookup),
    status: tool.getByRole('status').first(), alert: tool.getByRole('alert'),
    result: tool.getByTestId('source-map-result'), excerpt: tool.locator('pre'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
})

test('looks up a generated position using the keyboard and exports the location', async ({ page }) => {
  const apiCalls: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url())
  })
  await page.goto(route)
  const f = controls(page)
  await expect(f.status).toHaveText(f.t.waiting)
  await f.button(f.w.example).press('Enter')
  await expect(f.map).toBeFocused()
  await expect(f.column).toHaveValue('4')
  await f.column.press('Enter')
  await expect(f.status).toHaveText(f.t.found)
  await expect(f.result.locator('dt').first()).toHaveText(f.t.source)
  await expect(f.result.locator('dt').nth(1)).toHaveText(f.t.originalPosition)
  await expect(f.result.getByText('src/app.ts', { exact: true })).toBeVisible()
  await expect(f.result.getByText('2:3', { exact: true })).toBeVisible()
  const excerpt = f.tool.getByRole('region', { name: f.t.excerpt, exact: true })
  await excerpt.focus()
  await expect(excerpt).toBeFocused()
  await expect(excerpt).toHaveText('greet("IT Tools")')

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const json = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(json)).toEqual({
    generated: { file: 'app.min.js', line: 1, column: 4, segmentColumn: 1 },
    original: { source: 'src/app.ts', sourceRoot: '../', line: 2, column: 3, name: 'greet' },
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('source-map-position.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(json)

  await f.column.fill('7')
  await expect(f.result).toHaveCount(0)
  await f.column.press('Enter')
  await expect(f.result.getByText('2:8', { exact: true })).toBeVisible()
  await expect(f.result.getByText('greet', { exact: true })).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.map).toBeFocused()
  await expect(f.map).toHaveValue('')
  await expect(f.line).toHaveValue('1')
  await expect(f.column).toHaveValue('1')
  await expect(f.status).toHaveText(f.t.waiting)
  expect(apiCalls).toEqual([])
})

test('loads a UTF-8 map and distinguishes no mapping from invalid input', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), f.open.press('Enter')])
  const map = JSON.stringify({ version: 3, sources: ['lib/café.ts'], mappings: 'AAAA,I;KACA' })
  await chooser.setFiles({ name: 'production.map', mimeType: 'application/json', buffer: Buffer.from(`\ufeff${map}`) })
  await expect(f.map).toHaveValue(map)
  await f.lookup.click()
  await expect(f.result.getByText('lib/café.ts', { exact: true })).toBeVisible()
  await expect(f.excerpt).toHaveCount(0)

  await f.column.fill('5')
  await f.lookup.click()
  await expect(f.status).toHaveText(f.t.unmapped)
  await expect(f.alert).toHaveCount(0)
  await expect(f.result.getByText('lib/café.ts', { exact: true })).toHaveCount(0)

  await f.file.setInputFiles({ name: 'invalid.map', mimeType: 'application/json', buffer: Buffer.from([255]) })
  await expect(f.alert).toHaveText(f.t.errors.fileRead)
  await expect(f.open).toBeFocused()
  await expect(f.open).toHaveAccessibleDescription(`${f.t.mapHint} ${f.t.errors.fileRead}`)
  await expect(f.map).toHaveValue(map)
  await expect(f.result).toHaveCount(0)

  await f.lookup.click()
  await expect(f.alert).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.unmapped)
  await f.line.fill('2')
  await f.column.fill('6')
  await f.lookup.click()
  await expect(f.result.getByText('2:1', { exact: true })).toBeVisible()
})

test('associates invalid coordinates and malformed maps with their controls', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.lookup.click()
  await expect(f.alert).toHaveText(f.t.errors.empty)
  await expect(f.map).toBeFocused()
  for (const [value, error] of [
    ['{bad json', f.t.errors.json],
    ['{"version":3,"sections":[]}', f.t.errors.indexed],
    ['{"version":3,"sources":["app.ts"],"mappings":"AAAA;g"}', f.t.errors.mapping.replace('{line}', '2')],
  ]) {
    await f.map.fill(value)
    await f.lookup.click()
    await expect(f.alert).toHaveText(error)
    await expect(f.map).toBeFocused()
    await expect(f.map).toHaveAttribute('aria-invalid', 'true')
    await expect(f.map).toHaveAccessibleDescription(`${f.t.mapHint} ${error}`)
    await expect(f.result).toHaveCount(0)
  }

  await f.button(f.w.example).click()
  for (const field of [f.line, f.column]) {
    await field.fill('0')
    await f.lookup.click()
    await expect(f.alert).toHaveText(f.t.errors.position)
    await expect(field).toBeFocused()
    await expect(field).toHaveAccessibleDescription(`${f.t.positionHint} ${f.t.errors.position}`)
    await field.fill('1')
  }
  await f.lookup.click()
  await expect(f.status).toHaveText(f.t.found)
  await expect(f.alert).toHaveCount(0)
})

test('finds the tool in the full category, global search, favorites and recent history', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await expect(category).toBeVisible()
  if (await category.getAttribute('aria-expanded') === 'false') await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const tools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const index = tools.findIndex(tool => tool.id === id)
  expect(index).toBeGreaterThanOrEqual(8)
  for (let current = 0; current < Math.floor(index / 36); current++) {
    await page.getByRole('button', { name: '下一页', exact: true }).click()
  }
  const link = page.getByTestId(`tool-card-${id}`).getByRole('link')
  await expect(link).toBeVisible()
  await page.getByTestId('tool-search').fill('堆栈定位')
  await expect(link).toHaveAttribute('href', `/zh${route}`)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('反查源码')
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
  await expect(link).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(link).toHaveAttribute('href', `/zh${route}`)
})

test('renders translated controls, an error, results and FAQ answers in each language', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.map).toHaveCSS('direction', 'ltr')
    await expect(f.column).toHaveCSS('direction', 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    await expect(f.status).toHaveText(f.t.waiting)
    await f.map.fill('{"version":3,"sources":["app.ts"],"mappings":"AAAA;g"}')
    await f.lookup.click()
    await expect(f.alert).toHaveText(f.t.errors.mapping.replace('{line}', new Intl.NumberFormat(locale).format(2)))
    await f.button(f.w.example).click()
    await f.lookup.click()
    await expect(f.status).toHaveText(f.t.found)
    await expect(f.result.getByText(f.t.originalPosition, { exact: true })).toBeVisible()
    await expect(f.result.getByText('2:3', { exact: true })).toHaveCSS('direction', 'ltr')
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
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('fits a narrow phone, landscape and desktop in the site themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.lookup.click()
  for (const [width, height] of [[320, 844], [680, 360], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    if (width === 320) await expect(f.lookup).toBeInViewport({ ratio: 1 })
    const input = (await f.map.boundingBox())!
    const output = (await f.result.boundingBox())!
    if (width < 1000) expect(output.y).toBeGreaterThan(input.y + input.height)
    else expect(output.x).toBeGreaterThan(input.x + input.width)

    for (const theme of width === 680 ? ['Light'] : ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(0)
      await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await f.button(f.w.copy).scrollIntoViewIfNeeded()
      const isReachable = await f.button(f.w.copy).evaluate(button => {
        const { x, y, width, height } = button.getBoundingClientRect()
        return button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      })
      expect(isReachable).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
